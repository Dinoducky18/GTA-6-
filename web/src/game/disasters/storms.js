// The two disasters that are weather taken to its end: a hurricane and a blizzard. Both
// take the simulated sky over (sim.hold) for some game hours, so everything the weather
// already does gets worse by itself: the wind pushes cars and throws street furniture,
// the rain or snow fills the air, people stay in, traffic crawls. What they add:
//   hurricane   a build-up over game hours (forecast cone, alerts, boards, evacuation:
//               hurricane_prep.js), then the sea rising up the shore (storm surge), power
//               cuts district by district, trees and things coming down, flooded streets,
//               debris in the air that can hit you (hurricane_fx.js), and an aftermath
//   blizzard    a whiteout, snow that gets deep enough to hold cars fast, ice, the cold
//               itself, branches breaking under the snow

import * as THREE from 'three';
import { bearing } from './tornado.js';
import { HurricaneFx } from './hurricane_fx.js';
import { HurricanePrep } from './hurricane_prep.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const BOARD = { life: 2.2, size0: 0.5, size1: 0.5, r: 0.2, g: 0.16, b: 0.1, alpha: 0.9, grav: 1.5, drag: 1.5 };
const SPRAY = { life: 1.6, size0: 2, size1: 7, r: 0.8, g: 0.84, b: 0.88, alpha: 0.14, drag: 2 };
const SNOW = { life: 1.8, size0: 2.5, size1: 8, r: 0.95, g: 0.96, b: 1, alpha: 0.16, drag: 2 };
const _v = new THREE.Vector3();

// What both do when something comes down near the player: a tree is felled and the
// nearest car to it, parked or not, is crushed under it.
function treeFall(d, game, mgr, radius) {
    const P = game.playerPos();
    // a parked car somewhere round the player, and the tree nearest to it
    // (none left close by, after other storms have taken them: a little farther out)
    const parked = [];
    for (const R of [radius, radius * 2.5]) {
        const list = game.world.colliders.query(P.x, P.z, R);
        for (let i = 0; i < list.length; i++) { const c = list[i]; if (c.parked && !c.parked.taken && c.alive !== false && Math.hypot(c.x - P.x, c.z - P.z) > 7) parked.push(c); }
        if (parked.length) break;
    }
    const a = Math.random() * 6.283, r = 8 + Math.random() * radius;
    const pick = parked.length ? parked[Math.floor(Math.random() * parked.length)] : null;
    const x = pick ? pick.x : P.x + Math.cos(a) * r, z = pick ? pick.z : P.z + Math.sin(a) * r;
    let tree = null, bd = 1e9;
    mgr.treesNear(x, z, 14, (e) => { const dd = (e.t.x - x) ** 2 + (e.t.z - z) ** 2; if (!e.down && dd < bd) { bd = dd; tree = e; } });
    if (tree) mgr.fell(tree, 180 + Math.random() * 120, false, d);
    // what stood under it is woken now and crushed a moment later (crush(), below): a frame
    // builds a car or dents one, not both
    mgr.wake(x, z, 4, 1, d);
    (d.falls || (d.falls = [])).push({ x, z, t: 0.2 });
}

// The blow of what came down, on the car under it.
function crush(d, h, game, mgr) {
    const f = d.falls && d.falls[0];
    if (!f) return;
    f.t -= h;
    if (f.t > 0) return;
    const P = game.playerPos();
    let hit = 0, tried = 0;
    mgr.vehiclesNear(f.x, f.z, 5, (v, dx, dz) => {
        if (hit || v === game.vehicle || v.emergency) return;
        tried++;
        if (!mgr.hitCar(v, 9 + Math.random() * 5, dx || 1, dz, d, 0.95)) return;
        mgr.hitCar(v, 7, -(dx || 1), -dz, null, 0.9, true);
        hit++;
    });
    if (hit || !tried || f.t < -2) d.falls.shift();        // (done, nothing there, or given up)
    if (hit && game.audio && game.audio.ok) game.audio.at(f.x, P.y, f.z).impact(14, false);
}

// Hurricane names: invented, one a storm (none of them taken from anywhere).
const NAMES = ['Aurelio', 'Brisa', 'Calder', 'Delphine', 'Ezequiel', 'Fenna', 'Gaspar', 'Halina', 'Isandro', 'Jessamy', 'Kestrel', 'Lucero', 'Marisol', 'Nerio', 'Odalys', 'Pellam', 'Rosalba', 'Silvan', 'Tamsin', 'Ulric', 'Velia', 'Wendell'];
// by category: metres of surge at the peak and the wind at the centre (km/h)
const SURGE = [0, 2.2, 2.6, 3.0, 3.3, 3.6];
const KMH = [0, 135, 165, 195, 230, 265];

// A hurricane, as an event of its own (README "Weather and disasters"): a build-up over game
// hours (hurricane_prep.js: the forecast cone, alerts, boards on the windows, empty shelves,
// evacuation jams, queues for fuel), landfall (the old storm: the sky held, the surge, power
// cut district by district, trees and debris; hurricane_fx.js: cars in the flood, debris
// floating, boats on the street, trees across the roads, sheets flying, lightning), and an
// aftermath of hours (the water draining, crews clearing the roads, the power coming back
// district by district, the player's property damage and the insurance).
//   o.buildup   game hours from the first advisory to landfall (0: the old 30 s warning)
//   o.cat       1..5 (natural storms: mostly 1-3)
// (round 12) A random spot on the coast a storm travelling (hx, hz) comes ashore on: land a little above the sea,
// with open water a few hundred metres back along the track. null when none is found.
export function coastSpot(game, hx, hz, tries = 600) {
    const plan = game.world && game.world.plan;
    if (!plan) return null;
    const G = { x0: -6705, z0: -10395, w: 299 * 45, d: 363 * 45 };
    for (let i = 0; i < tries; i++) {
        const x = G.x0 + Math.random() * G.w, z = G.z0 + Math.random() * G.d;
        let h;
        try { h = plan.heightAt(x, z); } catch (e) { continue; }
        if (!(h > 0.4 && h < 6)) continue;
        let sea = 0;
        for (const back of [150, 300, 500]) { try { if (plan.heightAt(x - hx * back, z - hz * back) < -0.5) sea++; } catch (e) { /* off the map */ } }
        if (sea >= 2) return { x, z };
    }
    return null;
}

export class Hurricane {
    constructor(game, mgr, o) {
        this.game = game; this.mgr = mgr;
        const r = Math.random();
        this.cat = clamp(Math.round(o.cat ?? (o.natural ? (r < 0.35 ? 1 : r < 0.65 ? 2 : r < 0.85 ? 3 : r < 0.96 ? 4 : 5) : 3)), 1, 5);
        this.name = o.name || NAMES[(mgr.stormN = ((mgr.stormN ?? Math.floor(Math.random() * NAMES.length)) + 1)) % NAMES.length];
        this.kmh = KMH[this.cat];
        this.rise = o.surge ?? SURGE[this.cat];         // metres of storm surge at the peak
        // seconds of the manager's clock: about eight game hours of storm at the default day
        this.build = o.build ?? 45; this.peak = o.peak ?? 150; this.decay = o.decay ?? 60;
        this.drainT = o.drain ?? 150;                   // the aftermath: the water off, the roads cleared (about five game hours)
        this.sph = mgr.secsPerHour();
        this.buildupH = o.buildup ?? (o.natural ? 30 : 0);
        this.warn = this.buildupH > 0 ? this.buildupH * this.sph : 30;
        this.k = 0;
        this.fallT = 4; this.hurtT = 3; this.cutT = 3; this.cutTried = false; this.bldT = 2;
        this.sirenOn = false;
        const ang = (o.heading ?? -0.6) + (Math.random() - 0.5) * 0.3;     // the way it travels: north-west (x east, z south)
        this.hx = Math.sin(ang); this.hz = -Math.cos(ang);
        // (round 12, owner's decision) where it comes ashore: a random spot on the coast it comes in from; the track and
        // the warnings (news, phone, the map's cone) say where, and the player may drive there or get away from it.
        // o.landfall: 'player' (where the player is: the old behaviour, tests) or { x, z } forces the spot.
        const L = o.landfall === 'player' ? { x: o.x, z: o.z } : o.landfall && Number.isFinite(o.landfall.x) ? o.landfall : coastSpot(game, this.hx, this.hz) || { x: o.x, z: o.z };
        this.lx = L.x; this.lz = L.z;
        this.speed = 1400;                                // metres of track a game hour
        this.outDir = 1;
        try { this.place = game.world.districtName(this.lx, this.lz) || 'the coast'; } catch (e) { this.place = 'the coast'; }
        this.fx = new HurricaneFx(game, mgr, this);
        this.prep = this.buildupH > 0 ? new HurricanePrep(game, mgr, this) : null;
        this.power = [];                                  // the districts whose power is out: { id, back }
    }
    // where the eye is, h game hours from landfall (negative: before)
    eyeAt(h) { return { x: this.lx + this.hx * this.speed * h, z: this.lz + this.hz * this.speed * h }; }
    hoursToLandfall() { return this.phase === 'warning' ? Math.max(0, (this.warn - this.t) / this.sph) : 0; }
    announce() {
        if (this.prep) return;             // (the build-up has its own alerts, stage by stage)
        const f = this.mgr.wx.forecast;
        f.warn(`HURRICANE WARNING: ${this.name}, category ${this.cat}: destructive wind, flooding rain and a storm surge on the coast. Get off the roads and away from the sea.`, 12);
        f.say(`Hurricane ${this.name} is about to make landfall near ${this.place}. Winds of ${this.kmh} km/h, the sea rising up to ${this.rise.toFixed(1)} m along the shore, power cuts.`, 10);
        if (this.game.audio) this.game.audio.alert();
    }
    dangerAt() { return this.phase === 'active' ? 0.5 + 0.5 * this.k : 0; }
    line() {
        if (this.phase === 'warning') {
            const H = this.hoursToLandfall();
            return this.prep ? `HURRICANE ${this.name.toUpperCase()} (cat ${this.cat}): landfall in ${H < 1 ? 'under an hour' : Math.round(H) + ' h'}${this.prep.evacuating ? ', evacuate the Keys and the coast' : ''}` : `HURRICANE ${this.name.toUpperCase()} WARNING`;
        }
        if (this.phase === 'aftermath') return `Hurricane ${this.name} damage: ${this.power.length ? this.power.length + ' districts without power, ' : ''}${this.game.world.weather.seaRise > 0.2 ? 'roads flooded' : 'roads being cleared'}`;
        return `HURRICANE ${this.name.toUpperCase()}: wind ${Math.round(this.game.world.weather.windSpeed * 3.6)} km/h, surge ${this.game.world.weather.seaRise.toFixed(1)} m`;
    }
    // the build-up (disasters.js calls this through the warning)
    warnStep(h, game) { if (this.prep) this.prep.step(h, game); }
    // Hours forward through the build-up (the settings' button, for looking at it): the clock goes with it.
    skip(hours) {
        if (this.phase !== 'warning') return false;
        const left = (this.warn - this.t) / this.sph;
        const hrs = Math.min(hours, Math.max(0, left - 0.02));
        this.t += hrs * this.sph;
        this.game.hour = (this.game.hour + hrs) % 24;
        return hrs;
    }
    begin() {
        const w = this.game.world.weather;
        w.sim.hold('hurricane', this.mgr.rate > 4);
        this.sirenOn = true;
        if (this.prep) this.prep.done(this.game);
        const f = this.mgr.wx.forecast;
        if (this.prep) { f.warn(`${this.name} has made landfall near ${this.place}: category ${this.cat}, ${this.kmh} km/h. Stay inside, away from windows.`, 10); if (this.game.audio) this.game.audio.alert(); }
        if (this.game.phone && this.game.phone.notify) try { this.game.phone.notify({ from: 'Emergency Alert', text: `Hurricane ${this.name} is making landfall near ${this.place}. Take shelter now. Do not drive through flood water.` }); } catch (e) { /* the phone's business */ }
    }
    // (round 12) how hard it hits where the player is: 1 within about 1.5 km of landfall, down to 0.3 from 6 km
    nearK(P) { return clamp(1.15 - Math.hypot(P.x - this.lx, P.z - this.lz) / 5000, 0.3, 1); }
    step(h, game) {
        const mgr = this.mgr, w = game.world.weather, P = game.playerPos();
        const total = this.build + this.peak + this.decay;
        this.near = this.nearK(P);
        this.k = clamp(Math.min(this.t / this.build, (total - this.t) / this.decay), 0, 1) * this.near;
        // the surge follows the wind onto the shore; once it is up, most of the water stays on the
        // land as the wind drops (it drains in the aftermath, over hours)
        const hold = this.t > this.build + this.peak ? 0.6 + 0.4 * this.k : this.k;
        w.seaRise = Math.max(w.seaRise, 0) + (this.rise * hold - w.seaRise) * Math.min(1, h * 0.4);
        this.peakSea = Math.max(this.peakSea || 0, w.seaRise);
        if (this.t > this.build + this.peak && !this.released) { this.released = true; w.set(w.setting, mgr.rate > 4); }
        crush(this, h, game, mgr);
        this.fx.step(h, game, this.k);
        this.powerStep(h, game);
        if (this.k < 0.4) return this.t < total;
        this.sirenOn = this.t < this.build + 10;
        // things come down
        this.fallT -= h;
        if (this.fallT <= 0) { this.fallT = 5 + Math.random() * 6; treeFall(this, game, mgr, 60); }
        // buildings (when they can be damaged at all)
        this.bldT -= h;
        if (this.bldT <= 0) {
            this.bldT = 3;
            const a = Math.random() * 6.283, r = 20 + Math.random() * 120, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
            mgr.damageBuildings(x, game.world.groundAt(x, z) + 10 + Math.random() * 20, z, 25, 1.2e6 * this.k, 'wind', this);
            if (game.world.groundAt(x, z) < w.seaRise) mgr.damageBuildings(x, w.seaRise, z, 30, 8e5, 'flood', this);
        }
        // out in it on foot: something will hit you sooner or later
        this.hurtT -= h;
        if (this.hurtT <= 0) {
            this.hurtT = 3 + Math.random() * 4;
            if (game.mode === 'foot' && game.wx.windNow > 28) {
                mgr.hurtPlayer(7 + Math.random() * 6, this);
                game.player.knock = Math.max(game.player.knock, 1.1);
                if (game.audio) game.audio.thud();
                mgr.wx.forecast.warn('Flying debris! Get inside a vehicle or behind a wall.', 4);
            }
        }
        return this.t < total;
    }
    // The power: district by district as the wind rises (nearest the eye first), back one by one in the aftermath.
    powerStep(h, game) {
        const mgr = this.mgr;
        this.cutT -= h;
        // (round 23: the first district goes dark as soon as the wind is up, not up to a dozen game minutes later: the storm's
        // first power cut came at a different moment every time, and some landfalls were over before it)
        const first = this.phase === 'active' && this.k > 0.45 && !this.power.length && !this.cutTried;
        if (this.cutT > 0 && !first) return;
        if (first) this.cutTried = true;
        this.cutT = 6 + Math.random() * 6;
        if (this.phase === 'active' && this.k > 0.45) {
            // (round 12: round the landfall, not round the player)
            const near = mgr.districtsNear(this.lx, this.lz, 2600).filter((d) => !this.power.some((p) => p.id === d.id));
            if (near.length) {
                const d = near[Math.floor(Math.random() * Math.min(3, near.length))];
                mgr.districtOutage(d.id, true);
                this.power.push({ id: d.id, name: d.name });
                if (this.power.length === 1 || Math.random() < 0.3) mgr.wx.forecast.say(`Power cut: ${d.name} is without electricity.`, 6);
            }
        }
    }
    frame(dt, game, st) {
        if (this.phase === 'warning') { if (this.prep) this.prep.frame(dt, game); this.trafficK(game); return; }
        if (this.phase === 'aftermath') { this.fx.frame(dt, game, 0); return; }
        if (this.phase !== 'active') return;
        const w = game.world.weather, fx = this.mgr.fx, cam = game.camera.position;
        const wind = game.wx.windNow || 0;
        st.debrisExtra = Math.max(st.debrisExtra, this.k);
        st.flood = Math.max(st.flood, w.seaRise > 0.5 && game.world.groundAt(cam.x, cam.z) < w.seaRise + 3 ? 0.8 : 0);
        this.fx.frame(dt, game, this.k);
        if (wind < 22) return;
        // boards, branches and sheets of spray going by
        this.emit = (this.emit || 0) + fx.cap * 0.12 * dt * this.k;
        const n = Math.floor(this.emit);
        this.emit -= n;
        for (let i = 0; i < n; i++) {
            const up = -55 - Math.random() * 25, side = (Math.random() - 0.5) * 110;
            const x = cam.x + w.windX * up - w.windZ * side, z = cam.z + w.windZ * up + w.windX * side;
            const gy = game.world.groundAt(x, z);
            const o = i % 2 ? SPRAY : BOARD;
            fx.spawn(x, gy + 0.5 + Math.random() * (o === BOARD ? 9 : 4), z, w.windX * wind * 0.9, o === BOARD ? 2 + Math.random() * 4 : 0.5, w.windZ * wind * 0.9, o);
        }
    }
    // (wxgame.js sets the traffic for the weather before the disasters run: the evacuation adds to it)
    trafficK(game) { if (this.prep && this.prep.evacuating && game.traffic) game.traffic.weatherK = Math.max(game.traffic.weatherK ?? 1, 1.7); }
    settle() {
        const g = this.game, w = g.world.weather, P = g.playerPos();
        if (!this.released) w.set(w.setting, this.mgr.rate > 4);
        this.sirenOn = false;
        this.site = this.mgr.response.open(P.x, P.z, 75, 80, { max: 6, vehicles: ['firetruck', 'ambulance', 'police'] });
        this.fx.crews(g);
        this.mgr.wx.forecast.say(`Hurricane ${this.name} has passed ${bearing(w.windX, w.windZ)}. The water is going down. Crews are clearing the roads; the power will come back district by district.`, 9);
        this.property = this.fx.property(g, this.peakSea || this.rise);
        this.drain0 = w.seaRise;
        // when each district gets its power back (spread over the aftermath)
        const n = this.power.length;
        this.power.forEach((p, i) => { p.back = this.drainT * (0.25 + 0.65 * (i + 1) / Math.max(1, n)) * (0.85 + Math.random() * 0.3); });
    }
    // the water runs off over hours, the crews clear the roads, the lights come back
    after(h, game) {
        const w = this.game.world.weather, p = clamp(this.t / this.drainT, 0, 1);
        w.seaRise = Math.max(0, (this.drain0 ?? 0) * (1 - p) * (1 - p * 0.3));
        this.fx.waterStep(h, game || this.game);
        for (let i = this.power.length - 1; i >= 0; i--) {
            const d = this.power[i];
            if (this.t < d.back) continue;
            this.mgr.districtOutage(d.id, false);
            this.power.splice(i, 1);
            this.restored = (this.restored || 0) + 1;
            if (Math.random() < 0.5 || !this.power.length) this.mgr.wx.forecast.say(`Power restored in ${d.name}.${this.power.length ? '' : ' Every district has its power back.'}`, 6);
        }
        const left = this.fx.clear(h, game || this.game, p);
        return this.t < this.drainT || w.seaRise > 0.01 || (left && this.t < this.drainT * 1.3);
    }
    end() {
        const w = this.game.world.weather;
        w.seaRise = 0;
        w.set(w.setting, false);
        if (this.site) this.mgr.response.close(this.site);
        for (const d of this.power) this.mgr.districtOutage(d.id, false);
        this.power.length = 0;
        this.fx.dispose(this.game);
        if (this.prep) { this.prep.done(this.game); this.prep.clearBoards(); }
    }
    // the cone of the track on the map (forecast.js radar): P(x, z) gives canvas pixels, mpp metres a pixel
    drawMap(ctx, P, mpp) {
        if (this.phase !== 'warning' && this.phase !== 'active') return;
        const H = this.hoursToLandfall(), ahead = Math.max(H + 6, 8);
        const t0 = this.phase === 'active' ? this.t / this.sph : -H;
        const pts = [];
        for (let i = 0; i <= 12; i++) {
            const hrs = t0 + (ahead * i) / 12, e = this.eyeAt(hrs);
            const r = (300 + 160 * Math.max(0, hrs - t0)) / mpp;
            pts.push({ e: P(e.x, e.z), r });
        }
        ctx.save();
        // (the circles' union is the cone: filled once as one path, so the overlaps do not darken it, then outlined)
        ctx.beginPath();
        for (const q of pts) { ctx.moveTo(q.e[0] + q.r, q.e[1]); ctx.arc(q.e[0], q.e[1], q.r, 0, 6.2832); }
        ctx.fillStyle = 'rgba(255,200,55,0.24)'; ctx.fill('nonzero');
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
        for (let i = 0; i < pts.length; i += 3) { const q = pts[i]; ctx.beginPath(); ctx.arc(q.e[0], q.e[1], q.r, 0, 6.2832); ctx.stroke(); }
        ctx.strokeStyle = '#ffc837'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]);
        ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.e[0], q.e[1]) : ctx.moveTo(q.e[0], q.e[1]))); ctx.stroke();
        ctx.setLineDash([]);
        // the eye now, and the landfall point
        const e = pts[0].e, L = P(this.lx, this.lz);
        ctx.fillStyle = '#e8322a'; ctx.beginPath(); ctx.arc(e[0], e[1], 7, 0, 7); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e[0], e[1], 7, 0, 7); ctx.stroke();
        ctx.fillStyle = '#ffc837'; ctx.beginPath(); ctx.moveTo(L[0], L[1] - 8); ctx.lineTo(L[0] + 7, L[1] + 5); ctx.lineTo(L[0] - 7, L[1] + 5); ctx.closePath(); ctx.fill();
        ctx.font = '800 12px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
        ctx.fillText(`${this.name} (cat ${this.cat})${this.phase === 'warning' ? `: landfall in ${Math.round(H)} h` : ''}`, e[0] + 11, e[1] + 4);
        ctx.restore();
    }
}

export class Blizzard {
    constructor(game, mgr, o) {
        this.game = game; this.mgr = mgr;
        this.warn = 25;
        this.len = o.len ?? 150;
        this.k = 0;
        this.fallT = 6; this.coldT = 0; this.stuckSaid = false;
    }
    announce() {
        const f = this.mgr.wx.forecast;
        f.warn('BLIZZARD WARNING: heavy snow and gales, visibility near nothing. Do not travel.', 12);
        f.say('Blizzard warning. Heavy snow, drifting, whiteout conditions and ice. Stay where you are if you can.', 10);
        if (this.game.audio) this.game.audio.alert();
    }
    dangerAt() { return this.phase === 'active' ? 0.4 + 0.5 * this.k : 0; }
    line() { return this.phase === 'warning' ? 'BLIZZARD WARNING' : this.phase === 'aftermath' ? `Deep snow: ${Math.round(this.game.world.weather.snowDepth)} cm, ice on the roads` : 'BLIZZARD: whiteout'; }
    begin() { this.game.world.weather.sim.hold('blizzard', this.mgr.rate > 4); }
    step(h, game) {
        const mgr = this.mgr, w = game.world.weather;
        this.k = clamp(Math.min(this.t / 20, (this.len - this.t) / 20), 0, 1);
        // (when the test runs it fast the snow has no time to fall: it is laid down)
        if (mgr.rate > 4) { const sim = w.sim; for (let i = 0; i < sim.snowD.length; i++) { sim.snowD[i] = Math.min(60, sim.snowD[i] + h * 0.35); sim.ice[i] = Math.min(1, sim.ice[i] + h * 0.01); } sim.groundVersion++; }
        crush(this, h, game, mgr);
        if (this.k < 0.5) return this.t < this.len;
        // branches and trees break under the snow and the wind
        this.fallT -= h;
        if (this.fallT <= 0) {
            this.fallT = 7 + Math.random() * 8; treeFall(this, game, mgr, 45);
            // light street furniture gives way under the snow and the gale (umbrellas, bins, bus shelters)
            const P = game.playerPos(), a = Math.random() * 6.283;
            mgr.breakProps(P.x + Math.cos(a) * 25, P.z + Math.sin(a) * 25, 30, 300, 1, (dx, dz, out) => out.set(w.windX * 4, 0.6, w.windZ * 4), this);
        }
        // the cold: on foot, out in it, health drains slowly
        this.coldT -= h;
        if (this.coldT <= 0) {
            this.coldT = 2.5;
            if (game.mode === 'foot') { mgr.hurtPlayer(3, this); if (!this.coldSaid) { this.coldSaid = true; mgr.wx.forecast.warn('You are freezing. Get into a vehicle.', 5); } }
        }
        // a car that can no longer move
        const v = game.vehicle;
        if (v && v.type === 'car' && w.snowDepth > 30 && !this.stuckSaid && v.speed < 2 && v.controls.throttle > 0.5) { this.stuckSaid = true; mgr.wx.forecast.warn('The snow is too deep: the car is stuck.', 5); }
        return this.t < this.len;
    }
    frame(dt, game) {
        if (this.phase !== 'active' || this.k < 0.3) return;
        // sheets of blown snow along the ground
        const w = game.world.weather, fx = this.mgr.fx, cam = game.camera.position, wind = game.wx.windNow || 0;
        this.emit = (this.emit || 0) + fx.cap * 0.1 * dt * this.k;
        const n = Math.floor(this.emit);
        this.emit -= n;
        for (let i = 0; i < n; i++) {
            const up = -40 - Math.random() * 20, side = (Math.random() - 0.5) * 90;
            const x = cam.x + w.windX * up - w.windZ * side, z = cam.z + w.windZ * up + w.windX * side;
            fx.spawn(x, game.world.groundAt(x, z) + 0.4 + Math.random() * 2.5, z, w.windX * wind * 0.8, 0.3, w.windZ * wind * 0.8, SNOW);
        }
    }
    settle() {
        const g = this.game, w = g.world.weather, P = g.playerPos();
        w.set(w.setting, this.mgr.rate > 4);
        // (snow ploughs there are none: the fire brigade and the police close the worst of it)
        this.site = this.mgr.response.open(P.x, P.z, 70, 70, { max: 5, vehicles: ['police', 'ambulance'] });
        this.mgr.wx.forecast.say(`The blizzard is over. ${Math.round(w.snowDepth)} cm of snow on the ground, ice under it. Roads are being cleared.`, 9);
    }
    // the roads are cleared: the snow goes faster than the thaw alone would take it
    after(h) {
        const sim = this.game.world.weather.sim;
        if (this.mgr.rate > 4 || sim.fix === null) for (let i = 0; i < sim.snowD.length; i++) sim.snowD[i] = Math.max(0, sim.snowD[i] - h * 0.25);
        sim.groundVersion++;
        return this.t < 70;
    }
    end() {
        const w = this.game.world.weather;
        w.set(w.setting, false);
        if (this.site) this.mgr.response.close(this.site);
    }
}
void _v;
