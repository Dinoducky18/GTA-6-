// Things to do in the Florida Keys (world/keys/ and world/districts/keys.js build the
// islands). activities.js makes one KeysActivities and calls update(dt) and blips(out).
//
//   races        the Overseas Highway Time Trial (US-1 from Key Largo to Key West, every
//                bridge), the Seven Mile Bridge Sprint, the Island Hop Jet-Ski Race in the
//                bay beside the Seven Mile Bridge, the Reef Run speedboat race inside Key
//                Largo's reef (activities.js's own race code; best times saved under ids
//                700 and up)
//   rentals      a jet ski or a speedboat from the marinas ($40 / $90): it is waiting at the
//                end of the dock and you are on it
//   charter      deep-sea fishing out of Islamorada's sport fishing piers ($200): the boat
//                takes you past the reef to the deep water, then a fight on the line (E when
//                the tension is in the green); mahi-mahi to keep, tarpon and blue marlin
//                tagged and let go
//   seaplane     from Marathon's seaplane base: the hop to Key West's harbour ($150; land on
//                the water there) and the Seaplane Race through gates over the chain; the
//                aircraft floats on the water (its ground is the sea's surface)
//   smuggling    at night only, from the Key West harbour: two bales picked up off the reef,
//                brought to a mangrove cove on Big Pine Key; the police are after you from
//                the first bale ($2,500)
//   snorkel      the state park's reef trip: swim or take a boat to three buoys on the reef
//                and look down through the clear water at the coral (there is no camera
//                under the surface: the view is from just above it)
//   viewpoints   the sunset at the Key West pier (time passes to the sunset, the view west)
//                and the climb up the Key West lighthouse (the view round the old town)
// The hidden packages and postcards of the Keys come with the rest of the map's
// (actsites.js deals the Keys' squares last, so the old ones keep their ids).

import * as THREE from 'three';
import { DISTRICTS, KEYS_D0 } from '../world/plan.js';
import { KEYS, KD, BLOBS, centreZ, centreX } from '../world/keys/keysplan.js';
import { Rng } from '../core/rng.js';
import { Boat } from '../vehicles/boat.js';
import { Plane } from '../vehicles/plane.js';
import { merge, box } from '../core/geom.js';
import { usd, money } from './prices.js';

const KIND = {
    race: { cat: 'race', icon: 'flag', color: '#ff8a3c', name: 'Race', kind: 'activity: race' },
    boatrace: { cat: 'race', icon: 'boat', color: '#2ad8c8', name: 'Boat race', kind: 'activity: race on the water (a boat or a jet ski)' },
    rental: { cat: 'dealer', icon: 'boat', color: '#2ad8c8', name: 'Boat rental', kind: 'rental: a jet ski or a speedboat' },
    charter: { cat: 'other', icon: 'boat', color: '#3cc8ff', name: 'Fishing charter', kind: 'activity: deep-sea fishing (on foot at the dock)' },
    seaplane: { cat: 'dealer', icon: 'plane', color: '#f0f0ff', name: 'Seaplane base', kind: 'activity: seaplane hop and seaplane race' },
    smuggle: { cat: 'crime', icon: 'boat', color: '#c9a227', name: 'Night run', kind: 'crime: a smuggler\'s boat run (at night)' },
    snorkel: { cat: 'other', icon: 'dot', color: '#7dffe0', name: 'Reef trip', kind: 'activity: snorkel the reef (on foot)' },
    view: { cat: 'other', icon: 'dot', color: '#ffd27a', name: 'Viewpoint', kind: 'viewpoint (on foot)' },
};
const COL = { race: 0xff8a1a, boatrace: 0x2ad8c8, rental: 0x2ad8c8, charter: 0x3cc8ff, seaplane: 0xf0f0ff, smuggle: 0xc9a227, snorkel: 0x7dffe0, view: 0xffd27a };
export const KEYS_RACE0 = 700;
// (round 31: 2026 dollars, prices.js) rentals, the charter, the seaplane and the lighthouse are services; catches, runs and races rewards
const COST = { jetski: usd('service', 40), boat: usd('service', 90), charter: usd('service', 200), seaplane: usd('service', 150), lighthouse: usd('service', 5) };
const FISH = [
    { name: 'mahi-mahi', w: [8, 18], pay: usd('reward', 180), speed: 1.9, need: 5, keep: true },
    { name: 'tarpon', w: [30, 70], pay: usd('reward', 350), speed: 2.5, need: 6, keep: false },
    { name: 'blue marlin', w: [120, 300], pay: usd('reward', 900), speed: 3.2, need: 8, keep: false },
];

export class KeysActivities {
    constructor(act) {
        this.act = act;
        this.game = act.game;
        this.world = act.world;
        this.plan = act.plan;
        this.net = act.net;
        this.rng = new Rng(7401);
        this.markers = [];
        this.races = [];
        this.spawned = [];          // the boats and aircraft made for an activity (taken away again later)
        this.places = {};
        for (const p of this.world.content.places || []) if (/^(kl|isl|mar|bp|kw)_/.test(p.name)) this.places[p.name] = p;
        const tryDo = (name, fn) => { try { fn(); } catch (e) { console.warn(`keys activities: ${name}`, e); } };
        tryDo('road races', () => this.makeRoadRaces());
        tryDo('water races', () => this.makeWaterRaces());
        tryDo('rentals', () => this.makeRentals());
        tryDo('charter', () => this.makeCharter());
        tryDo('seaplane', () => this.makeSeaplane());
        tryDo('smuggling', () => this.makeSmuggling());
        tryDo('snorkel', () => this.makeSnorkel());
        tryDo('viewpoints', () => this.makeViews());
    }
    get prog() { const p = this.game.progress; return p.keys || (p.keys = { fish: {}, runs: 0, sunset: 0, lighthouse: 0, reef: 0, hops: 0 }); }

    // ------------------------------------------------------------ helpers
    H(x, z) { return this.plan.heightAt(x, z); }
    // from (x, z) along the step o until the ground is under water (the shore), or null
    shore(x, z, o, max = 200) { for (let s = 0; s < max; s += 2) if (this.H(x + o[0] * s, z + o[1] * s) < 0.4) return { x: x + o[0] * s, z: z + o[1] * s }; return null; }
    // the first point along o that has `depth` of water round it
    open(x, z, o, depth = -1.6, max = 600) {
        for (let s = 0; s < max; s += 4) {
            const px = x + o[0] * s, pz = z + o[1] * s;
            if (this.H(px, pz) < depth && this.H(px + 5, pz) < depth && this.H(px - 5, pz) < depth && this.H(px, pz + 5) < depth && this.H(px, pz - 5) < depth) return { x: px, z: pz };
        }
        return null;
    }
    // the side of a place's lot towards the water (as the lot builder chose it)
    waterDir(p) {
        const t = [[0, -1], [1, 0], [0, 1], [-1, 0]];
        for (let r = 30; r < 240; r += 15) {
            let best = null, bh = 0.4;
            for (const o of t) { const h = this.H(p.x + o[0] * r, p.z + o[1] * r); if (h < bh) { bh = h; best = o; } }
            if (best) return best;
        }
        return t[0];
    }
    marker(type, x, z, r, data) {
        const m = this.act.addMarker(type === 'boatrace' ? 'race' : type, x, z, r, { color: COL[type], kindInfo: KIND[type], keys: true, ...data });
        this.markers.push(m);
        return m;
    }
    // a foot marker (walked into: E uses it)
    footMarker(type, x, z, name, hint, use) {
        return this.marker(type, x, z, 2.6, { name, foot: true, hint, hintDrive: 'Get out of the vehicle here', use });
    }
    // a boat or an aircraft made for the player, put down and boarded
    spawn(v, x, z, yaw, y) {
        const g = this.game;
        v.place(x, y ?? this.world.groundAt(x, z), z, yaw);
        v.onCrash = (veh, impact, px, py, pz) => g.onCrash(veh, impact, px, py, pz);
        v.onProp = (col, speed, veh) => g.onProp(col, speed, veh);
        v.rental = true;
        g.scene.add(v.group);
        g.vehicles.push(v);
        v.syncVisual(1, 0);
        this.spawned.push(v);
        if (g.mode === 'drive') g.exitVehicle();
        g.enterVehicle(v, true);
        return v;
    }
    pay(n, why) { const g = this.game; g.money += n; if (g.audio && g.audio.cash) g.audio.cash(); g.autosaveSoon && g.autosaveSoon(why || 'keys'); return n; }
    charge(n) { const g = this.game; if (g.money < n) { g.ui.message(`That costs ${money(n)}`, 2.5); return false; } g.money -= n; return true; }
    begin(c, title) { const a = this.act; a.current = c; a.setMarkersVisible(false); if (title) this.game.ui.big(title, 1.8); return c; }

    // ------------------------------------------------------------ races on the road
    us1Path(fromX, fromZ, toX, toZ) {
        const net = this.net, a = net.nearestNode(fromX, fromZ), b = net.nearestNode(toX, toZ);
        const path = net.route(a, b, 40000);
        return path ? path.map((id) => net.nodes[id]) : null;
    }
    gates(nodes, step) {
        const out = []; let acc = 0;
        for (let k = 1; k < nodes.length; k++) {
            acc += Math.hypot(nodes[k].x - nodes[k - 1].x, nodes[k].z - nodes[k - 1].z);
            if (acc >= step || k === nodes.length - 1) { out.push({ x: nodes[k].x, z: nodes[k].z, y: this.world.groundAt(nodes[k].x, nodes[k].z, nodes[k].y + 2) }); acc = 0; }
        }
        return out;
    }
    addRace(id, name, start, checkpoints, speed, extra = {}) {
        if (!start || !checkpoints || checkpoints.length < 3) return null;
        let len = Math.hypot(checkpoints[0].x - start.x, checkpoints[0].z - start.z);
        for (let k = 1; k < checkpoints.length; k++) len += Math.hypot(checkpoints[k].x - checkpoints[k - 1].x, checkpoints[k].z - checkpoints[k - 1].z);
        const race = { id, name, start, checkpoints, length: len, par: Math.round(len / speed), keys: true, ...extra };
        const type = extra.water ? 'boatrace' : 'race';
        race.marker = this.marker(type, start.x, start.z, 4, { race, name, onWater: !!extra.water, onStart: extra.onStart ? () => extra.onStart(race) : null, hintDrive: extra.hint || null });
        this.races.push(race);
        return race;
    }
    makeRoadRaces() {
        const X = KEYS.X_NS, Z = KEYS.Z_EW;
        // the Overseas Highway Time Trial: from Key Largo's north end to Key West, gates every 450 m
        {
            const nodes = this.us1Path(X, 420, -6050, Z);
            const s = this.act.kerbSpot(X, 380);
            if (nodes && s) this.addRace(KEYS_RACE0, 'Overseas Highway Time Trial', s, this.gates(nodes, 450), 25, { hint: 'E: Overseas Highway Time Trial (US-1 to Key West)' });
        }
        // the Seven Mile Bridge Sprint: Marathon's west end to Big Pine Key
        {
            const nodes = this.us1Path(380, Z, -3260, Z);
            const s = this.act.kerbSpot(440, Z);
            if (nodes && s) this.addRace(KEYS_RACE0 + 1, 'Seven Mile Bridge Sprint', s, this.gates(nodes, 330), 26, { hint: 'E: Seven Mile Bridge Sprint' });
        }
    }

    // ------------------------------------------------------------ races on the water
    makeWaterRaces() {
        const X = KEYS.X_NS, Z = KEYS.Z_EW, W = (x, z) => ({ x, z, y: 0.6 });
        const county = this.act.county;
        const startOnWater = (r) => (county ? county.startOnWater(r, ['boat']) : null);
        // the Island Hop: in the bay north of the Seven Mile Bridge, out to Pigeon Key's old bridge and back
        {
            const pts = [];
            for (let x = 350; x > -2700; x -= 340) { const z = centreZ(x) - 260 + (pts.length % 2 ? 70 : -40); if (this.H(x, z) < -1.4) pts.push(W(x, z)); }
            for (let x = -2500; x < 300; x += 450) { const z = centreZ(x) - 470; if (this.H(x, z) < -1.4) pts.push(W(x, z)); }
            const st = this.open(600, Z - 220, [0, -1], -1.4, 400);
            if (st && pts.length >= 6) this.addRace(KEYS_RACE0 + 2, 'Island Hop Jet-Ski Race', { x: st.x, z: st.z, y: 0.5 }, pts, 15, { water: true, onStart: startOnWater, hint: 'E: Island Hop Jet-Ski Race (bring a jet ski or a boat)' });
        }
        // the Reef Run: inside Key Largo's reef, south along it and back further out
        {
            const pts = [];
            for (let z = 700; z < 2300; z += 260) { const x = centreX(z) + 360; if (this.H(x, z) < -1.6) pts.push(W(x, z)); }
            for (let z = 2200; z > 600; z -= 320) { const x = centreX(z) + 470; if (this.H(x, z) < -1.6) pts.push(W(x, z)); }
            const st = this.open(X + 200, 650, [1, 0], -1.6, 400);
            if (st && pts.length >= 6) this.addRace(KEYS_RACE0 + 3, 'Reef Run', { x: st.x, z: st.z, y: 0.5 }, pts, 17, { water: true, onStart: startOnWater, hint: 'E: Reef Run speedboat race (bring a boat)' });
        }
    }

    // ------------------------------------------------------------ rentals
    makeRentals() {
        // (the second boat on offer: boat.js type 1 the speedboat, 5 the flats skiff, 2 the party pontoon)
        const spots = [['Key Largo', KEYS.X_NS - 200, 1300, [-1, 0], 1], ['Islamorada', KEYS.X_NS - 180, 3500, [-1, 0], 5], ['Marathon', 1300, KEYS.Z_EW - 180, [0, -1], 2], ['Key West', -5900, KEYS.Z_EW - 380, [0, -1], 1]];
        const BIG = { 1: 'speedboat', 2: 'party pontoon', 5: 'flats skiff' };
        for (const [name, x0, z0, o, big] of spots) {
            const s = this.shore(x0, z0, o, 300);
            if (!s) continue;
            const land = { x: s.x - o[0] * 6, z: s.z - o[1] * 6 };
            const water = this.open(s.x, s.z, o, -1.4, 200);
            if (!water) continue;
            this.footMarker('rental', land.x, land.z, `${name} boat rental`, `E: ${name} rentals: jet ski ${money(COST.jetski)}, ${BIG[big]} ${money(COST.boat)} (E again within 2 s for the ${BIG[big]})`, () => this.rent(water, o, big, BIG[big]));
        }
    }
    rent(at, o, big = 1, label = 'speedboat') {
        const g = this.game, now = g.realTime || 0;
        // E once: the jet ski; E twice quickly: the speedboat
        const second = this.lastRent && now - this.lastRent < 2;
        this.lastRent = now;
        if (second && this.rentT) { clearTimeout(this.rentT); this.rentT = null; if (!this.charge(COST.boat)) return; this.spawn(new Boat(this.world, big), at.x, at.z, Math.atan2(o[0], o[1]), 0.3); g.ui.message(`${label[0].toUpperCase() + label.slice(1)} rented: bring it back when you are done`, 3); return; }
        if (this.rentT) return;
        this.rentT = setTimeout(() => {
            this.rentT = null;
            if (!this.charge(COST.jetski)) return;
            this.spawn(new Boat(this.world, 0), at.x, at.z, Math.atan2(o[0], o[1]), 0.3);
            g.ui.message('Jet ski rented', 2.5);
        }, 450);
    }

    // ------------------------------------------------------------ deep-sea fishing
    makeCharter() {
        const p = this.places.isl_charters;
        if (!p) return;
        const o = this.waterDir(p);
        this.charterAt = { x: p.x, z: p.z, o };
        this.footMarker('charter', p.x - o[0] * 6, p.z - o[1] * 6, 'Islamorada fishing charters', `E: deep-sea fishing charter (${money(COST.charter)})`, () => this.startCharter());
    }
    startCharter() {
        const g = this.game, C = this.charterAt;
        if (!this.charge(COST.charter)) return;
        const s = this.shore(C.x, C.z, C.o, 120) || { x: C.x, z: C.z };
        const water = this.open(s.x, s.z, C.o, -1.6, 300);
        if (!water) { g.money += COST.charter; g.ui.message('The boats are all out', 2); return; }
        // (the charter boat: the sport-fishing yacht, boat.js type 3)
        const boat = this.spawn(new Boat(this.world, 3), water.x, water.z, Math.atan2(C.o[0], C.o[1]), 0.3);
        // the grounds: deep water past the reef on the ocean side (east of Islamorada)
        const gx = centreX(3400) + 1450, gz = 3400;
        const self = this, fish = FISH[Math.min(2, Math.floor(this.rng.next() * 3.3))];
        const c = {
            kind: 'charter', stage: 'out', boat, grounds: { x: gx, z: gz }, fish, t: 0, reel: 0, miss: 0, m: 0,
            update(dt) { self.updateCharter(this, dt); },
            blips(out) { if (this.stage === 'out') out.push({ x: gx, z: gz, color: '#3cc8ff', size: 7, edge: true, cat: 'objective', label: 'Fishing grounds', kind: 'deep water past the reef' }); },
        };
        this.begin(c, 'FISHING CHARTER');
        g.ui.message('Take the boat out past the reef to the deep water (the blue ring), then stop.', 4);
    }
    updateCharter(c, dt) {
        const g = this.game, a = this.act, v = g.vehicle;
        if (v !== c.boat) { a.endActivity('Charter over'); return; }
        const p = v.group.position;
        if (c.stage === 'out') {
            a.gpsTarget = c.grounds; a.gpsLabel = 'Fishing grounds';
            const d = Math.hypot(p.x - c.grounds.x, p.z - c.grounds.z);
            g.ui.mission(`Fishing charter<br><span style="font-size:14px">to the grounds: ${Math.round(d)} m${d < 90 ? ' &middot; stop the boat' : ''}</span>`);
            if (d < 90 && v.speed < 3) { c.stage = 'bite'; c.t = 1.5 + this.rng.next() * 3; g.ui.message('Lines out...', 2); }
            return;
        }
        a.gpsTarget = null;
        if (c.stage === 'bite') {
            c.t -= dt;
            g.ui.mission('Fishing charter<br><span style="font-size:14px">lines out, waiting for a bite</span>');
            if (c.t <= 0) { c.stage = 'fight'; c.t = 0; g.ui.big('FISH ON!', 1.5); if (g.audio) g.audio.beep(1); }
            return;
        }
        if (c.stage === 'fight') {
            // the tension swings; E when it is in the green reels in, E outside it loses line
            const F = c.fish;
            c.t += dt;
            c.m = 0.5 - 0.5 * Math.cos(c.t * F.speed + Math.sin(c.t * 0.7) * 1.3);
            const lo = 0.38, hi = 0.62;
            let bar = '';
            for (let k = 0; k < 24; k++) { const x = (k + 0.5) / 24, cur = Math.abs(x - c.m) < 0.5 / 24; bar += cur ? '<b style="color:#fff">|</b>' : x >= lo && x <= hi ? '<span style="color:#7dff9a">=</span>' : '<span style="color:#557">-</span>'; }
            g.ui.mission(`Fish on: something big<br><span style="font-family:monospace;font-size:20px">[${bar}]</span><br><span style="font-size:14px">reeled ${c.reel}/${F.need} &middot; slips ${c.miss}/3 &middot; E: reel</span>`);
            if (g.input.consume('start')) {
                if (c.m >= lo && c.m <= hi) { c.reel++; if (g.audio) g.audio.beep(2); } else { c.miss++; if (g.audio) g.audio.beep(0); }
                if (c.reel >= F.need) {
                    const w = Math.round(F.w[0] + (F.w[1] - F.w[0]) * this.rng.next());
                    const P = this.prog; P.fish[F.name] = Math.max(P.fish[F.name] || 0, w);
                    const pay = this.pay(F.pay, 'fishing');
                    a.endActivity(`A ${w} kg ${F.name}${F.keep ? ' for the cooler' : ', tagged and let go'}  +$${pay}`);
                } else if (c.miss >= 3) a.endActivity(`The ${F.name} threw the hook`);
            }
        }
    }

    // ------------------------------------------------------------ the seaplane
    makeSeaplane() {
        const p = this.places.mar_seaplane;
        if (!p) return;
        const o = this.waterDir(p);
        const s = this.shore(p.x, p.z, o, 150) || p;
        this.seaWater = this.open(s.x, s.z, o, -1.4, 300);
        if (!this.seaWater) return;
        this.footMarker('seaplane', p.x - o[0] * 4, p.z - o[1] * 4, 'Marathon seaplane base', `E: seaplane hop to Key West (${money(COST.seaplane)})  -  E twice: the Seaplane Race`, () => this.seaplaneMenu(o));
        // Key West's harbour: where the hop ends (on the water off the sunset pier)
        const kw = this.places.kw_sunset;
        this.kwWater = kw ? this.open(kw.x, kw.z - 60, [0, -1], -2, 500) : null;
    }
    seaplaneMenu(o) {
        const g = this.game, now = g.realTime || 0;
        const second = this.lastSea && now - this.lastSea < 2;
        this.lastSea = now;
        if (second && this.seaT) { clearTimeout(this.seaT); this.seaT = null; this.startSeaplaneRace(o); return; }
        if (this.seaT) return;
        this.seaT = setTimeout(() => { this.seaT = null; this.startHop(o); }, 450);
    }
    // a light aircraft that floats: its ground is never below the sea's surface
    seaplane(o) {
        const w = this.world;
        const fw = Object.create(w);
        fw.groundAt = (x, z, y) => Math.max(w.groundAt(x, z, y), w.waterLevelAt(x, z) + 0.05);
        const v = new Plane(fw, 0);
        // the floats, in the bridges' material (already compiled)
        if (w.keysBridges && w.keysBridges.mat) {
            const parts = [];
            for (const s of [-1, 1]) { parts.push(box(0.5, 0.45, 5.6, 0xf2f2f2, s * 1.3, -0.35, 0.3, [0, 0.5, 0, 0])); parts.push(box(0.1, 0.9, 0.1, 0x9a9a9a, s * 1.3, 0.2, 1.2, [0, 0.5, 0, 0])); parts.push(box(0.1, 0.9, 0.1, 0x9a9a9a, s * 1.3, 0.2, -0.8, [0, 0.5, 0, 0])); }
            const m = new THREE.Mesh(merge(parts), w.keysBridges.mat);
            v.group.add(m);
        }
        v.seaplane = true;
        void o;
        return v;
    }
    startHop(o) {
        const g = this.game;
        if (!this.kwWater) { g.ui.message('No flights today', 2); return; }
        if (!this.charge(COST.seaplane)) return;
        const v = this.spawn(this.seaplane(o), this.seaWater.x, this.seaWater.z, Math.atan2(o[0], o[1]));
        const dest = this.kwWater, self = this;
        const c = {
            kind: 'seahop', v, dest, t: 0,
            update(dt) {
                const gg = self.game, a = self.act;
                if (gg.vehicle !== v) { a.endActivity('Flight abandoned'); return; }
                this.t += dt;
                const p = v.group.position, d = Math.hypot(p.x - dest.x, p.z - dest.z);
                a.gpsTarget = dest; a.gpsLabel = 'Key West harbour';
                gg.ui.mission(`Seaplane hop to Key West<br><span style="font-size:14px">${(d / 1000).toFixed(1)} km &middot; land on the water and stop</span>`);
                if (d < 160 && v.onGround && v.speed < 3) { self.prog.hops++; const pay = self.pay(usd('reward', 400), 'seaplane'); a.endActivity(`Landed in Key West harbour  +$${pay}`); }
            },
            blips(out) { out.push({ x: dest.x, z: dest.z, color: '#f0f0ff', size: 7, edge: true, cat: 'objective', label: 'Key West harbour', kind: 'land on the water here' }); },
        };
        this.begin(c, 'SEAPLANE HOP');
        g.ui.message('W: throttle up, take off from the water, fly west along the bridges to Key West, land in the harbour.', 5);
    }
    // the Seaplane Race: gates in the air over the chain (40 m across, below 250 m), finish on the water at Key West
    startSeaplaneRace(o) {
        const g = this.game;
        if (!this.kwWater) return;
        const v = this.spawn(this.seaplane(o), this.seaWater.x, this.seaWater.z, Math.atan2(o[0], o[1]));
        const Z = KEYS.Z_EW, pts = [];
        for (const x of [-300, -1300, -2300, -3200, -3900, -4600, -5300]) pts.push({ x, z: centreZ(x) + (pts.length % 2 ? 140 : -140), y: 60 + (pts.length % 3) * 25 });
        pts.push({ x: this.kwWater.x, z: this.kwWater.z, y: 1, water: true });
        const self = this, best = this.prog.seaRace || 0;
        const c = {
            kind: 'searace', v, pts, idx: 0, t: 0,
            update(dt) {
                const gg = self.game, a = self.act;
                if (gg.vehicle !== v) { a.endActivity('Race abandoned'); return; }
                this.t += dt;
                const p = v.group.position, cp = this.pts[this.idx];
                const d = Math.hypot(p.x - cp.x, p.z - cp.z);
                a.gpsTarget = cp; a.gpsLabel = `Seaplane Race: ${cp.water ? 'finish' : 'gate ' + (this.idx + 1)}`;
                const m = a.checkpointMesh; m.visible = true; m.position.set(cp.x, cp.y, cp.z); m.scale.setScalar(cp.water ? 3 : 4); m.rotation.y = this.idx ? Math.atan2(cp.x - this.pts[this.idx - 1].x, cp.z - this.pts[this.idx - 1].z) : -Math.PI / 2;
                gg.ui.mission(`Seaplane Race<br><span style="font-size:28px">${fmt(this.t)}</span><br><span style="font-size:14px">${cp.water ? 'land at the finish' : 'gate ' + (this.idx + 1) + '/' + (this.pts.length - 1)} &middot; ${Math.round(d)} m${best ? ' &middot; best ' + fmt(best) : ''}</span>`);
                const ok = cp.water ? d < 120 && v.onGround && v.speed < 6 : d < 40 && p.y < 260;
                if (ok) {
                    this.idx++; if (gg.audio) gg.audio.beep(2);
                    if (this.idx >= this.pts.length) {
                        m.scale.setScalar(1);
                        const rec = !self.prog.seaRace || this.t < self.prog.seaRace;
                        if (rec) self.prog.seaRace = Math.round(this.t * 100) / 100;
                        const pay = self.pay(usd('reward', this.t < 200 ? 1500 : this.t < 260 ? 900 : 400), 'race');
                        a.endActivity(`Seaplane Race: ${fmt(this.t)}${rec ? ' (new best)' : ''}  +$${pay}`);
                    }
                }
            },
            onEnd() { self.act.checkpointMesh.scale.setScalar(1); },
            blips(out) { const cp = this.pts[this.idx]; if (cp) out.push({ x: cp.x, z: cp.z, color: '#f0f0ff', size: 7, edge: true, cat: 'objective', label: 'Gate', kind: 'fly through' }); },
        };
        this.begin(c, 'SEAPLANE RACE');
        void Z;
    }

    // ------------------------------------------------------------ the night run
    makeSmuggling() {
        const kw = this.places.kw_sunset;
        if (!kw) return;
        const s = this.shore(kw.x + 120, kw.z, [0, -1], 300);
        if (!s) return;
        this.smugWater = this.open(s.x, s.z, [0, -1], -1.6, 300);
        // a cove of mangroves on Big Pine Key's bay side (the big islet north of it)
        const cove = BLOBS.find((b) => b.d === KD.BIG_PINE && b.r >= 80) || BLOBS[0];
        this.cove = this.open(cove.x, cove.z + cove.r + 4, [0, 1], -1.2, 200) || { x: cove.x, z: cove.z + cove.r + 30 };
        this.footMarker('smuggle', s.x, s.z + 8, 'Night run', 'E: a night run for the fishermen who do not fish (after 8 pm)', () => this.startSmuggle());
    }
    startSmuggle() {
        const g = this.game, h = g.hour;
        if (!(h >= 20 || h < 5)) { g.ui.message('Come back after dark (8 pm)', 2.5); return; }
        if (!this.smugWater) return;
        const boat = this.spawn(new Boat(this.world, 1), this.smugWater.x, this.smugWater.z, Math.PI, 0.3);
        // two bales off the reef south of Key West and Big Pine Key
        const bales = [-5600, -3900].map((x) => ({ x, z: centreZ(x) + 1050, got: false }));
        const self = this;
        const c = {
            kind: 'smuggle', boat, bales, cove: this.cove, stage: 0, t: 0, limit: 420,
            update(dt) {
                const gg = self.game, a = self.act;
                if (gg.vehicle !== boat) { a.endActivity('Run abandoned'); return; }
                this.t += dt;
                if (this.t > this.limit) { a.endActivity('Daylight: the run is off'); return; }
                const p = boat.group.position;
                const tgt = this.stage < 2 ? this.bales.find((b) => !b.got) : this.cove;
                const d = Math.hypot(p.x - tgt.x, p.z - tgt.z);
                a.gpsTarget = tgt; a.gpsLabel = this.stage < 2 ? 'Bale' : 'The cove';
                gg.ui.mission(`Night run<br><span style="font-size:14px">${this.stage < 2 ? `bales ${this.stage}/2` : 'to the cove on Big Pine Key'} &middot; ${Math.round(d)} m &middot; ${Math.round(this.limit - this.t)} s</span>`);
                if (this.stage < 2 && d < 14) {
                    tgt.got = true; this.stage++;
                    if (gg.audio) gg.audio.beep(2);
                    if (this.stage === 1 && gg.police) { gg.police.raise(2, 2, p); gg.ui.message('A patrol saw you: lose them and get to the cove', 3); }
                }
                if (this.stage === 2 && d < 25 && boat.speed < 4) { self.prog.runs++; const pay = self.pay(usd('reward', 2500), 'smuggle'); a.endActivity(`The bales are ashore  +$${pay}`); }
            },
            blips(out) { const tgt = this.stage < 2 ? this.bales.find((b) => !b.got) : this.cove; if (tgt) out.push({ x: tgt.x, z: tgt.z, color: '#c9a227', size: 7, edge: true, cat: 'objective', label: this.stage < 2 ? 'Bale' : 'The cove', kind: 'night run' }); },
        };
        this.begin(c, 'NIGHT RUN');
        g.ui.message('Two bales are floating off the reef. Pick them up and bring them to the mangrove cove on Big Pine Key.', 5);
    }

    // ------------------------------------------------------------ the reef trip
    makeSnorkel() {
        const p = this.places.kl_park;
        if (!p) return;
        const o = [1, 0];
        const s = this.shore(p.x, p.z, o, 300);
        if (!s) return;
        // three buoys on the reef patches east of the park
        this.buoys = [];
        for (let k = 0; k < 3; k++) {
            const z = p.z + (k - 1) * 220;
            for (let x = centreX(z) + 600; x < centreX(z) + 920; x += 10) if (this.H(x, z) > -2.3 && this.H(x, z) < -1.2) { this.buoys.push({ x, z }); break; }
        }
        if (this.buoys.length < 2) return;
        this.footMarker('snorkel', s.x - 4, s.z, 'Reef trip', 'E: snorkel the reef (swim or take a boat out to the buoys)', () => this.startSnorkel());
    }
    startSnorkel() {
        const self = this, buoys = this.buoys.map((b) => ({ ...b, seen: false }));
        const c = {
            kind: 'snorkel', buoys, look: 0, t: 0,
            update(dt) {
                const g = self.game, a = self.act, P = g.playerPos();
                this.t += dt;
                if (this.t > 600) { a.endActivity('The reef trip is over'); return; }
                if (this.look > 0) {
                    // the view down through the clear water at the coral (from just above the surface)
                    this.look -= dt;
                    g.debugCam = { x: P.x, y: 2.2, z: P.z, yaw: this.t * 0.2, pitch: -1.35 };
                    if (this.look <= 0) g.debugCam = null;
                    return;
                }
                const b = this.buoys.find((q) => !q.seen);
                if (!b) { self.prog.reef++; const pay = self.pay(usd('reward', 300), 'reef'); a.endActivity(`You saw the reef  +$${pay}`); return; }
                const d = Math.hypot(P.x - b.x, P.z - b.z);
                a.gpsTarget = b; a.gpsLabel = 'Reef buoy';
                g.ui.mission(`Reef trip<br><span style="font-size:14px">buoy ${this.buoys.filter((q) => q.seen).length + 1}/${this.buoys.length} &middot; ${Math.round(d)} m</span>`);
                const still = g.mode === 'foot' ? g.player.swimming : g.vehicle && g.vehicle.speed < 3;
                if (d < 16 && still) { b.seen = true; this.look = 4; g.ui.message('Coral heads, sea fans, a school of fish', 3); }
            },
            onEnd() { self.game.debugCam = null; },
            blips(out) { for (const b of this.buoys) if (!b.seen) out.push({ x: b.x, z: b.z, color: '#7dffe0', size: 5, edge: true, cat: 'objective', label: 'Reef buoy', kind: 'swim here' }); },
        };
        this.begin(c, 'REEF TRIP');
    }

    // ------------------------------------------------------------ viewpoints
    makeViews() {
        const kw = this.places.kw_sunset;
        if (kw) {
            const s = this.shore(kw.x, kw.z, [0, -1], 160);
            if (s) this.footMarker('view', s.x, s.z + 4, 'Sunset pier', 'E: watch the sunset from the pier', () => this.startView('sunset', s.x, s.z - 55, 3.4, -Math.PI / 2 - 0.3, 0.02));
        }
        const lh = this.places.kw_lighthouse;
        if (lh) this.footMarker('view', lh.x + 4.5, lh.z, 'Key West lighthouse', `E: climb the lighthouse (${money(COST.lighthouse)})`, () => this.startView('lighthouse', lh.x, lh.z, 26, 0, -0.18));
    }
    startView(which, x, z, h, yaw, pitch) {
        const g = this.game, self = this;
        if (which === 'lighthouse' && !this.charge(COST.lighthouse)) return;
        const y0 = Math.max(this.world.groundAt(x, z), 0) + h;
        // the sunset: time runs on to it
        const target = 18.25, dur = which === 'sunset' ? 12 : 14;      // (the sun is down at about 18.5 on this map's clock)
        const c = {
            kind: 'view', t: 0,
            update(dt) {
                const gg = self.game, a = self.act;
                this.t += dt;
                if (which === 'sunset') {
                    const left = ((target - gg.hour) + 24) % 24;
                    if (left > 0.05 && left < 12) gg.hour = (gg.hour + Math.min(left, dt * Math.max(0.4, left / 2))) % 24;
                    gg.debugCam = { x, y: y0, z, yaw, pitch };
                } else {
                    gg.debugCam = { x, y: y0, z, yaw: yaw + this.t * (Math.PI * 2 / dur), pitch };
                }
                gg.ui.mission(which === 'sunset' ? 'Sunset at the pier' : 'The view from the lighthouse');
                if (this.t > dur) {
                    gg.debugCam = null;
                    const P = self.prog, first = !P[which];
                    P[which] = (P[which] || 0) + 1;
                    a.endActivity(first ? `${which === 'sunset' ? 'Sunset at the pier' : 'The lighthouse climb'}: seen  +$${self.pay(usd('reward', 100), 'view')}` : null);
                }
            },
            onEnd() { self.game.debugCam = null; },
            blips() {},
        };
        this.begin(c, null);
    }

    // ------------------------------------------------------------ frame
    update(dt) {
        // the aircraft and boats made for an activity: gone when the player is done with them and far away
        if (this.spawned.length) {
            this.tidyT = (this.tidyT || 0) - dt;
            if (this.tidyT <= 0) {
                this.tidyT = 3;
                const g = this.game, P = g.playerPos();
                for (let k = this.spawned.length - 1; k >= 0; k--) {
                    const v = this.spawned[k];
                    if (!g.vehicles.includes(v)) { this.spawned.splice(k, 1); continue; }
                    if (g.vehicle !== v && v.group.position.distanceTo(P) > 400) { g.removeVehicle(v); this.spawned.splice(k, 1); }
                }
            }
        }
    }
    blips(out) { void out; }
    // (for the tests)
    summary() {
        return { races: this.races.map((r) => ({ id: r.id, name: r.name, gates: r.checkpoints.length, len: Math.round(r.length), par: r.par })), markers: this.markers.map((m) => ({ type: m.type, name: m.name || (m.race && m.race.name), x: Math.round(m.x), z: Math.round(m.z) })), places: Object.keys(this.places) };
    }
}

function fmt(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; }
void DISTRICTS;
