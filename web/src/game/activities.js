// Things to do: street races against the clock through checkpoint gates, taxi shifts,
// stunt jumps off steel ramps, and forty postcards to find. Markers are rings of light
// with a beam above them; E (or the gamepad's X) starts what a marker offers.

import * as THREE from 'three';
import { DISTRICTS, ROAD_BY_ID } from '../world/plan.js';
import { Rng, clamp } from '../core/rng.js';
import { makeTextTexture } from '../world/textures.js';
import { CountyActivities } from './activities_county.js';
import { MapActivities } from './activities_map.js';
import { KeysActivities } from './keys.js';
import { MINI } from '../core/edition.js';
import { usd, rate, money } from './prices.js';

const RACE_NAMES = ['Harbor Sprint', 'Old Town Dash', 'Hill Climb', 'Ridge Run', 'Rust Run', 'Island Grand Prix'];
// What a marker is on the maps: the legend's kind, an icon, a colour, a name.
const KIND = {
    race: { cat: 'race', icon: 'flag', color: '#ff8a3c', name: 'Race', kind: 'activity: race' }, taxi: { cat: 'taxi', icon: 'taxi', color: '#ffc23a', name: 'Taxi rank', kind: 'activity: taxi job' },
    garage: { cat: 'garage', icon: 'wrench', color: '#5ee9e2', name: 'Garage', kind: 'garage: repairs and upgrades' }, gunshop: { cat: 'gunshop', icon: 'target', color: '#b98cff', name: 'Harbor Arms', kind: 'gun shop' },
    bike: { cat: 'dealer', icon: 'bike', color: '#ff7ab8', name: 'Motorbike dealer', kind: 'dealer: motorbikes' }, boat: { cat: 'dealer', icon: 'boat', color: '#2ad8c8', name: 'Boats', kind: 'boats to use' },
    plane: { cat: 'dealer', icon: 'plane', color: '#f0f0ff', name: 'Aircraft', kind: 'aircraft to use' }, other: { cat: 'other', icon: 'dot', color: '#ffffff', name: 'Place', kind: 'place' },
    // the places of crime (crime/*.js) and the characters' homes (roster.js); the categories
    // 'bank' and 'crime' are added to the big map's legend by crime/crimes.js
    store: { cat: 'shop', icon: 'bag', color: '#7fd0ff', name: 'Store', kind: 'shop: a till to rob at gunpoint' }, bank: { cat: 'bank', icon: 'cash', color: '#ffd700', name: 'Bank', kind: 'bank: a vault to rob' },
    hardware: { cat: 'shop', icon: 'wrench', color: '#ff7a3d', name: 'Hardware', kind: 'shop: petrol cans, tools, spray paint' }, clothes: { cat: 'shop', icon: 'bag', color: '#ff9ecb', name: 'Clothes shop', kind: 'shop: a change of clothes' },
    fence: { cat: 'crime', icon: 'cash', color: '#c9a227', name: 'Fence', kind: 'fence: sells stolen goods and buys them' }, chop: { cat: 'crime', icon: 'car', color: '#9aa3ad', name: 'Chop shop', kind: 'chop shop: pays for stolen cars, new plates' },
    home: { cat: 'property', icon: 'house', color: '#7dff9a', name: 'Home', kind: 'a character\'s home' },
};
const FOOT_R = 260;          // (metres: the markers of places walked into are drawn within this of the player)
const RING_NEAR = 260;
const COLORS = { race: 0xff8a1a, taxi: 0xffc837, garage: 0x00abeb, bike: 0xff4fa0, boat: 0x2ad8c8, plane: 0xf0f0ff, card: 0xffe066, gunshop: 0xb07cff,
    store: 0x4dd0e1, bank: 0xffd700, hardware: 0xff7a3d, fence: 0xc9a227, chop: 0x9aa3ad, clothes: 0xff9ecb, home: 0x7dff9a };

export class Activities {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.plan = game.world.plan;
        this.net = game.net;
        this.scene = game.scene;
        this.markers = [];
        this.current = null;     // running activity
        this.gps = null;         // (the route is game.nav's now; kept for code that still reads it)
        this.navTarget = null;
        this.rng = new Rng(4711);
        this.group = new THREE.Group();
        this.scene.add(this.group);
        this.ringGeo = new THREE.TorusGeometry(1, 0.08, 6, 40).rotateX(Math.PI / 2);
        this.beamGeo = new THREE.CylinderGeometry(1, 1, 60, 20, 1, true).translate(0, 30, 0);
        this.makeRaces();
        this.makeTaxi();
        this.makeRamps();
        this.makePostcards();
        for (const s of this.world.content.spots.garages) this.addMarker('garage', s.x, s.z, 4.5, { name: s.name, spot: s });
        this.checkpointMesh = this.makeGate();
        this.checkpointMesh.visible = false;
        this.group.add(this.checkpointMesh);
        this.nextGate = this.makeGate(0.45);
        this.nextGate.visible = false;
        this.group.add(this.nextGate);
        this.airborne = false;
        this.air = { t: 0, start: new THREE.Vector3(), ramp: null };
        // races, deliveries, minigames and postcards in all three counties (activities_county.js)
        this.county = new CountyActivities(this);
        // and many more, over the whole map, placed by rule (actsites.js, activities_map.js)
        try { this.map = new MapActivities(this); } catch (e) { console.warn('map activities', e); this.map = null; }
        // and the Florida Keys' own (keys.js)
        if (!MINI) try { this.keys = new KeysActivities(this); } catch (e) { console.warn('keys activities', e); this.keys = null; }
        // no parked car sits in a marker's ring
        if (game.parked) for (const m of this.markers) if (!m.hidden && m.type !== 'card') game.parked.clearAround(m.x, m.z, m.r + 1.5);
    }

    // ------------------------------------------------------------------ markers
    addMarker(type, x, z, r, data = {}) {
        const y = Math.max(this.world.groundAt(x, z), data.onWater ? 0.4 : -1e9) + 0.1;
        const color = data.color ?? COLORS[type] ?? 0xffffff;
        // (one ring material per colour, as for the beams: hundreds of crime places share a few)
        this.ringMats = this.ringMats || new Map();
        let rm = this.ringMats.get(color);
        if (!rm) { rm = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.9 }); this.ringMats.set(color, rm); }
        const ring = new THREE.Mesh(this.ringGeo, rm);
        ring.scale.setScalar(r);
        ring.position.set(x, y + 0.15, z);
        const beam = new THREE.Mesh(this.beamGeo, this.beamMaterial(color));
        beam.scale.set(r * 0.55, 1, r * 0.55);
        beam.position.set(x, y, z);
        this.group.add(ring); this.group.add(beam);
        // (round 23) the place's numbers are first made `null` and then set: so they are kept as number objects made once, not as
        // fractions held in place. The markers come in many shapes (whatever `data` adds), and update() reads x, z, y and r of
        // every one of them every frame: a fraction held in place, read from an object of an unforeseen shape, is a new number
        // object each time (hundreds a frame); a number object already made is not. They hardly ever change.
        const m = { type, x: null, y: null, z: null, r: null, ring, beam, ...data };
        m.x = 'x' in data ? data.x : x; m.y = 'y' in data ? data.y : y; m.z = 'z' in data ? data.z : z; m.r = 'r' in data ? data.r : r;
        this.markers.push(m);
        return m;
    }
    // A soft column of light: fades upwards, and fades away when the camera is close.
    beamMaterial(color) {
        this.beamMats = this.beamMats || new Map();
        if (this.beamMats.has(color)) return this.beamMats.get(color);
        const m = new THREE.ShaderMaterial({
            uniforms: { uColor: { value: new THREE.Color(color) }, uK: { value: 0.35 } },
            vertexShader: 'varying float vH; varying float vD; void main(){ vH = position.y / 60.0; vec4 wp = modelMatrix * vec4(position, 1.0); vD = distance(wp.xz, cameraPosition.xz); gl_Position = projectionMatrix * viewMatrix * wp; }',
            fragmentShader: 'uniform vec3 uColor; uniform float uK; varying float vH; varying float vD; void main(){ float a = (1.0 - vH) * (1.0 - vH) * smoothstep(8.0, 30.0, vD) * uK; gl_FragColor = vec4(uColor * a, 1.0); }',
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        });
        this.beamMats.set(color, m);
        return m;
    }

    // (a marker's ring lies flat on the ground: it is drawn only within RING_NEAR metres of
    // the player, the beam as far as the camera's reach; with markers in every county this
    // keeps their draw calls down. The markers of places walked into and the chop shops,
    // hundreds as the map is explored, are not drawn at all beyond FOOT_R: cullMarkers)
    setMarkersVisible(v) { this.markersOn = v; if (this.map) this.map.setVisible(v); for (const m of this.markers) { m.ring.visible = v && !m.hidden && !m.culled && (m.fare || m.near !== false); m.beam.visible = v && !m.hidden && !m.culled; } }
    cullMarkers(dt, P) {
        this.cullT = (this.cullT || 0) - dt;
        if (this.cullT > 0) return;
        this.cullT = 0.3;
        const R2 = FOOT_R * FOOT_R, on = this.markersOn !== false;
        for (const m of this.markers) {
            if (!m.foot && m.type !== 'chop') continue;
            const far = (m.x - P.x) ** 2 + (m.z - P.z) ** 2 > R2;
            if (far === !!m.culled) continue;
            m.culled = far;
            const show = !far && !m.hidden && on;
            m.ring.visible = show && m.near !== false; m.beam.visible = show;
        }
    }

    kerbSpot(x, z, minDist = 0, maxDist = 300) {
        const nr = this.plan.nearestRoad(x, z, maxDist);
        if (!nr) return null;
        const e = nr.edge, cls = ROAD_BY_ID[e.cls];
        const A = this.plan.nodes[e.a], B = this.plan.nodes[e.b];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const t = clamp(nr.t, 0.3, 0.7);
        const off = cls.width / 2 - (cls.park > 0 ? 1.2 : 1.6);
        const px = A.x + (B.x - A.x) * t - dz * off, pz = A.z + (B.z - A.z) * t + dx * off;
        void minDist;
        return { x: px, z: pz, y: this.plan.edgeHeight(e, t), yaw: Math.atan2(dx, dz), edge: e, t };
    }

    // ------------------------------------------------------------------ races
    makeRaces() {
        this.races = [];
        const starts = [[1, 0.0], [3, 0.0], [4, 0.0], [7, 0.0], [5, 0.0], [0, 0.0]];
        starts.forEach(([d, ], i) => {
            const ds = DISTRICTS[d];
            // (Pine Ridge has few roads: look further for its start)
            const sp = this.kerbSpot(ds.seed[0] + (i - 3) * 30, ds.seed[1] - 60, 0, d === 7 ? 900 : 300);
            if (!sp) return;
            const route = this.raceRoute(sp, i);
            if (!route || route.length < 4) return;
            let len = 0;
            for (let k = 1; k < route.length; k++) len += Math.hypot(route[k].x - route[k - 1].x, route[k].z - route[k - 1].z);
            const par = Math.round(len / (i === 5 ? 24 : 21));
            const race = { id: i, name: RACE_NAMES[i], start: sp, checkpoints: route, length: len, par };
            race.marker = this.addMarker('race', sp.x, sp.z, 4, { race });
            this.races.push(race);
        });
    }

    raceRoute(sp, seed) {
        const rng = new Rng(100 + seed);
        const net = this.net;
        let cur = sp.edge.b;
        const pts = [];
        const legs = seed === 5 ? 6 : 3;
        const used = new Set([cur]);
        for (let l = 0; l < legs; l++) {
            // pick a node 300-600 m away
            let target = -1;
            for (let k = 0; k < 40; k++) {
                const n = net.nodes[Math.floor(rng.next() * net.nodes.length)];
                const d = Math.hypot(n.x - net.nodes[cur].x, n.z - net.nodes[cur].z);
                if (d > 280 && d < (seed === 5 ? 900 : 600) && !used.has(n.id)) { target = n.id; break; }
            }
            let path = target >= 0 ? net.route(cur, target) : null;
            if (!path) {
                // sparse roads (Pine Ridge): choose among the nodes that are in range and
                // reachable instead of sampling the whole island
                const from = net.nodes[cur];
                const cands = net.nodes.filter((n) => { const d = Math.hypot(n.x - from.x, n.z - from.z); return d > 160 && d < 900 && !used.has(n.id); });
                for (let k = 0; k < 12 && cands.length && !path; k++) {
                    const n = cands.splice(Math.floor(rng.next() * cands.length), 1)[0];
                    const p = net.route(cur, n.id);
                    if (p && p.length > 2) { path = p; target = n.id; }
                }
            }
            if (!path) break;
            for (const id of path) { const n = net.nodes[id]; if (!pts.length || pts[pts.length - 1].id !== id) pts.push({ x: n.x, z: n.z, id }); }
            used.add(target);
            cur = target;
        }
        // thin to checkpoints every 120 m or so; the first gate is at the end of the
        // start road, so it is straight ahead at the start
        const out = [];
        let acc = 0;
        if (pts.length && Math.hypot(pts[0].x - sp.x, pts[0].z - sp.z) > 10) out.push({ x: pts[0].x, z: pts[0].z, y: this.world.groundAt(pts[0].x, pts[0].z) });
        for (let k = 0; k < pts.length; k++) {
            if (k > 0) acc += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
            if (k === pts.length - 1 || acc > 120) { out.push({ x: pts[k].x, z: pts[k].z, y: this.world.groundAt(pts[k].x, pts[k].z) }); acc = 0; }
        }
        return out;
    }

    makeGate(alpha = 0.85) {
        const g = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({ color: 0xff8a1a, transparent: true, opacity: alpha, toneMapped: false, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 0.35, 8, 48), mat);
        ring.position.y = 4;
        g.add(ring);
        const pyl = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xff6a00, emissiveIntensity: 0.6 });
        for (const s of [-1, 1]) {
            const p = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 4, 8), pyl);
            p.position.set(s * 7, 2, 0);
            g.add(p);
        }
        g.userData.mat = mat;
        return g;
    }

    startRace(race) {
        const g = this.game;
        const v = g.vehicle;
        if (!v) { g.ui.message('Races need a vehicle', 2); return; }
        // in the lane beside the marker, facing along the road towards the route (the
        // route leaves through the far end of the start road, node b)
        const s = g.laneSpot(race.start.edge, race.start.t);
        v.place(s.x, this.world.groundAt(s.x, s.z), s.z, s.yaw);
        this.current = { kind: 'race', race, idx: 0, time: -3, started: false, best: g.progress.races[race.id] };
        g.ui.big('3', 0.9);
        this.setMarkersVisible(false);
        if (g.audio) g.audio.beep(0);
    }

    headingTo(a, b, fallback) { return b ? Math.atan2(b.x - a.x, b.z - a.z) : fallback; }

    updateRace(dt) {
        const g = this.game, c = this.current, race = c.race;
        const v = g.vehicle;
        if (!v) { this.endActivity('Race abandoned'); return; }
        const prev = c.time;
        c.time += dt;
        if (c.time < 0) {
            // hold the car on the line during the countdown
            v.controls.throttle = 0; v.controls.brake = 1;
            if (Math.ceil(prev) !== Math.ceil(c.time)) { g.ui.big(String(Math.ceil(-c.time) || 'GO!'), 0.9); if (g.audio) g.audio.beep(Math.ceil(-c.time) ? 0 : 1); }
        } else if (!c.started) { c.started = true; g.ui.big('GO!', 1); if (g.audio) g.audio.beep(1); }
        const cp = race.checkpoints[c.idx];
        const nx = race.checkpoints[c.idx + 1];
        const p = v.group.position;
        // gates
        this.checkpointMesh.visible = true;
        this.checkpointMesh.position.set(cp.x, cp.y, cp.z);
        const prevCp = c.idx > 0 ? race.checkpoints[c.idx - 1] : race.start;
        this.checkpointMesh.rotation.y = Math.atan2(cp.x - prevCp.x, cp.z - prevCp.z);
        const last = c.idx === race.checkpoints.length - 1;
        this.checkpointMesh.userData.mat.color.setHex(last ? 0x7dff9a : 0xff8a1a);
        this.nextGate.visible = !!nx;
        if (nx) { this.nextGate.position.set(nx.x, nx.y, nx.z); this.nextGate.rotation.y = Math.atan2(nx.x - cp.x, nx.z - cp.z); }
        if (c.time > 0 && Math.hypot(p.x - cp.x, p.z - cp.z) < 9) {
            c.idx++;
            if (g.audio) g.audio.beep(2);
            if (c.idx >= race.checkpoints.length) { this.finishRace(); return; }
        }
        const t = Math.max(0, c.time);
        const best = c.best ? ` &middot; best ${fmt(c.best)}` : '';
        g.ui.mission(`${race.name}<br><span style="font-size:28px">${fmt(t)}</span><br><span style="font-size:14px">checkpoint ${c.idx + 1}/${race.checkpoints.length} &middot; gold ${fmt(race.par)}${best}</span>`);
        this.gpsTarget = cp; this.gpsLabel = last ? `${race.name}: finish` : `${race.name}: checkpoint ${c.idx + 1}`;
    }

    finishRace() {
        const g = this.game, c = this.current, race = c.race;
        const t = c.time;
        const medal = t <= race.par ? 'GOLD' : t <= race.par * 1.15 ? 'SILVER' : t <= race.par * 1.3 ? 'BRONZE' : null;
        const pay = usd('reward', medal === 'GOLD' ? 1500 : medal === 'SILVER' ? 900 : medal === 'BRONZE' ? 500 : 150);   // (round 31: 2026 dollars, prices.js)
        g.money += pay;
        const best = g.progress.races[race.id];
        const record = !best || t < best;
        if (record) g.progress.races[race.id] = Math.round(t * 100) / 100;
        g.ui.big(medal ? `${medal}!` : 'FINISHED', 3);
        if (this.onRaceFinished) { try { this.onRaceFinished(race, medal, t); } catch (e) { console.warn(e); } }
        g.ui.message(`${race.name}: ${fmt(t)}${record ? ' (new best)' : ''}  +$${pay}`, 5);
        if (g.audio) g.audio.fanfare();
        this.endActivity();
        g.autosaveSoon('race');
    }

    // ------------------------------------------------------------------ taxi
    makeTaxi() {
        for (const s of this.world.content.spots.taxi) this.addMarker('taxi', s.x, s.z, 4.5, { name: s.name, spot: s });
        this.fareMarker = this.addMarker('taxi', 0, 0, 3.5, { fare: true });
        this.fareMarker.hidden = true;
        this.fareMarker.ring.visible = false; this.fareMarker.beam.visible = false;
    }

    startTaxi() {
        const g = this.game;
        if (!g.vehicle || g.vehicle.type !== 'car') { g.ui.message('Taxi shifts need a car', 2); return; }
        if (g.jobs) { g.jobs.begin('taxi', g.vehicle, null); return; }      // (jobs.js: the fare walks up, tips, levels)
        this.current = { kind: 'taxi', stage: 'pickup', fares: 0, earned: 0, time: 0, limit: 0 };
        this.setMarkersVisible(false);
        this.newFare();
        g.ui.big('TAXI SHIFT', 2);
        g.ui.message('Pick up the passenger at the yellow ring. E ends the shift.', 4);
    }

    newFare() {
        const g = this.game, c = this.current;
        const P = g.playerPos();
        for (let k = 0; k < 30; k++) {
            const a = this.rng.float(0, Math.PI * 2), r = this.rng.float(220, 520);
            const s = this.kerbSpot(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r);
            if (!s) continue;
            c.pick = s;
            c.stage = 'pickup';
            c.time = 0;
            c.limit = 25 + r / 9;
            this.placeFare(s);
            // a waving passenger
            if (g.peds) {
                const p = g.peds.spawnAt(s.edge, 1, s.t * s.edge.len, 1);
                if (p) { p.mode = 'idle'; p.idle = 9999; p.x = s.x; p.z = s.z; p.wave = 1; c.passenger = p; const pv = g.peds.pave(s.edge, 1, s.t * s.edge.len, {}); p.x = pv.x; p.z = pv.z; }
            }
            return;
        }
    }

    placeFare(s) {
        const m = this.fareMarker;
        m.x = s.x; m.z = s.z; m.y = this.world.groundAt(s.x, s.z) + 0.1;
        m.ring.position.set(s.x, m.y + 0.15, s.z); m.beam.position.set(s.x, m.y, s.z);
        m.hidden = false; m.ring.visible = true; m.beam.visible = true;
    }

    updateTaxi(dt) {
        const g = this.game, c = this.current;
        const v = g.vehicle;
        if (!v) { this.endActivity(`Shift over: ${c.fares} fares, $${c.earned}`); return; }
        c.time += dt;
        const p = v.group.position;
        const tgt = c.stage === 'pickup' ? c.pick : c.drop;
        const d = Math.hypot(p.x - tgt.x, p.z - tgt.z);
        this.gpsTarget = tgt; this.gpsLabel = c.stage === 'pickup' ? 'Passenger' : 'Drop-off';
        const left = Math.max(0, c.limit - c.time);
        if (d < 7 && v.speed < 2.5) {
            if (c.stage === 'pickup') {
                if (g.people && c.passenger) g.people.seq.fare(v, true, c.passenger, c.passenger.look);      // walks to the door and gets in
                c.car = v;
                if (c.passenger && g.peds) { const i = g.peds.list.indexOf(c.passenger); if (i >= 0) g.peds.remove(i); c.passenger = null; }
                // destination 400-1200 m away
                for (let k = 0; k < 30; k++) {
                    // (one fare in four goes far: across the county, or into the next one)
                    const a = this.rng.float(0, Math.PI * 2), r = k < 15 && this.rng.chance(0.25) ? this.rng.float(1500, 4000) : this.rng.float(400, 1100);
                    const s = this.kerbSpot(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r);
                    if (!s) continue;
                    c.drop = s; c.stage = 'drop'; c.time = 0; c.limit = 30 + r / 10; c.dist = r; c.crashes = 0;
                    this.placeFare(s);
                    g.ui.message(`To ${this.world.districtName(s.x, s.z)}, please. ${Math.round(c.limit)} s.`, 3);
                    break;
                }
            } else {
                if (g.people) g.people.seq.fare(v, false);
                const fare = Math.round(rate('job', 25 + c.dist * 0.05));   // (round 31: 2026 dollars, prices.js: legal job pay)
                const tip = left > 0 ? Math.round(rate('job', left * 1.5)) : 0;
                g.money += fare + tip;
                c.earned += fare + tip; c.fares++;
                g.ui.message(`Fare $${fare}${tip ? ` + tip $${tip}` : ''}`, 3);
                if (g.audio) g.audio.cash();
                g.autosaveSoon('fare');
                this.newFare();
            }
        }
        g.ui.mission(`TAXI &middot; ${c.stage === 'pickup' ? 'pick up' : 'drop off'}<br><span style="font-size:26px">${Math.round(d)} m</span> &middot; ${c.stage === 'drop' ? `time ${Math.ceil(left)} s` : `fares ${c.fares}`}<br><span style="font-size:14px">earned $${c.earned} &middot; E to end the shift</span>`);
        if (this.game.input.consume('start')) this.endActivity(`Shift over: ${c.fares} fares, $${c.earned}`);
    }

    // ------------------------------------------------------------------ stunt ramps
    makeRamps() {
        this.ramps = [];
        const steel = new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.7, roughness: 0.4 });
        const stripe = new THREE.MeshStandardMaterial({ map: stripeTexture(), metalness: 0.3, roughness: 0.5 });
        this.rampMats = [steel, stripe];
        const L = 7, W = 4.2, Hh = 1.7;
        for (const [i, r] of this.world.content.spots.ramps.entries()) {
            // wedge rising along +z in local space
            const g = new THREE.BufferGeometry();
            const v = [
                -W / 2, 0, 0, W / 2, 0, 0, W / 2, Hh, L, -W / 2, 0, 0, W / 2, Hh, L, -W / 2, Hh, L,   // slope
                -W / 2, 0, 0, -W / 2, Hh, L, -W / 2, 0, L, W / 2, 0, 0, W / 2, 0, L, W / 2, Hh, L,  // sides
                -W / 2, 0, L, -W / 2, Hh, L, W / 2, Hh, L, -W / 2, 0, L, W / 2, Hh, L, W / 2, 0, L,  // back
            ];
            g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
            g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 4, 0, 0, 1, 4, 0, 4, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0], 2));
            g.computeVertexNormals();
            g.addGroup(0, 6, 1); g.addGroup(6, 12, 0);
            if (!this.rampGeo) this.rampGeo = g;
            const mesh = new THREE.Mesh(g, [steel, stripe]);
            mesh.position.set(r.x, r.y + 0.04, r.z);
            mesh.rotation.y = r.yaw;
            mesh.castShadow = true; mesh.receiveShadow = true;
            this.group.add(mesh);
            // a platform the wheels can drive up
            const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw);
            const ramp = { id: i, x: r.x, z: r.z, y: r.y, yaw: r.yaw, fx, fz, L, W, H: Hh, district: r.district };
            this.world.platforms.push({ ramp: true, custom: ramp, x0: r.x - 6, x1: r.x + 6, z0: r.z - 6, z1: r.z + 6, y0: 0, y1: 0 });
            this.ramps.push(ramp);
        }
        // let the world ask the ramps for height (the ramps by square of 32 m: the ground is
        // asked thousands of times a frame, and there are sixty ramps)
        const world = this.world;
        // (round 22: the world's own groundAt reads this table; it used to be wrapped in a second function here, and
        // every one of its thousands of calls a frame then handed four numbers on as new objects)
        this.rampGrid = new Map();
        for (const r of this.ramps) this.gridRamp(r);
        world.rampGrid = this.rampGrid;
        // the ramps' own platform entries are only for bookkeeping
        world.platforms = world.platforms.filter((p) => !p.custom);
    }
    gridRamp(r) {
        for (let dx = -8; dx <= 8; dx += 8) for (let dz = -8; dz <= 8; dz += 8) {
            const k = rampKey(r.x + dx, r.z + dz), l = this.rampGrid.get(k);
            if (!l) this.rampGrid.set(k, [r]); else if (!l.includes(r)) l.push(r);
        }
    }
    // More ramps (activities_map.js draws them, as instances, near the player): [{ id, x, z, y, yaw, district }]
    addRamps(list) {
        const L = 7, W = 4.2, Hh = 1.7;
        for (const r of list) {
            const ramp = { id: r.id, x: r.x, z: r.z, y: r.y, yaw: r.yaw, fx: Math.sin(r.yaw), fz: Math.cos(r.yaw), L, W, H: Hh, district: r.district, instanced: true };
            this.ramps.push(ramp);
            this.gridRamp(ramp);
        }
    }

    updateStunts(dt) {
        const g = this.game, v = g.vehicle;
        if (!v || v.type === 'plane' || v.type === 'heli' || v.type === 'boat') { this.airborne = false; return; }
        // floating in the sea is not a jump
        if (v.inWater > 0 || g.sunk > 0) { this.airborne = false; return; }
        const p = v.group.position;
        const air = v.groundedCount === 0 && v.airTime > 0.15;
        if (air && !this.airborne) {
            this.airborne = true;
            this.air.t = 0; this.air.start.copy(p);
            this.air.ramp = this.ramps.find((r) => Math.hypot(p.x - r.x, p.z - r.z) < 14) || null;
            this.air.maxY = p.y;
        }
        if (this.airborne) {
            this.air.t += dt;
            this.air.maxY = Math.max(this.air.maxY, p.y);
            if (!air && v.groundedCount >= 2) {
                this.airborne = false;
                const dist = Math.hypot(p.x - this.air.start.x, p.z - this.air.start.z);
                const t = this.air.t;
                // (a car put back on the road is not a jump either: too far for the time)
                if (t > 0.9 && dist > 12 && dist < t * 90) {
                    const r = this.air.ramp;
                    let pay = Math.round(rate('reward', 40 + dist * 4 + t * 30));   // (round 31: 2026 dollars, prices.js)
                    let txt = `STUNT JUMP ${Math.round(dist)} m`;
                    if (r && !g.progress.stunts.includes(r.id)) { g.progress.stunts.push(r.id); pay += usd('reward', 300); txt = `UNIQUE ${txt}`; }
                    g.money += pay;
                    g.ui.big(txt, 2.5);
                    g.ui.message(`${t.toFixed(1)} s in the air  +$${pay}  (${g.progress.stunts.length}/${this.ramps.length} ramps)`, 3);
                    if (g.autosaveSoon) g.autosaveSoon('stunt');
                    if (g.audio) g.audio.cash();
                }
            }
        }
    }

    // ------------------------------------------------------------------ postcards
    makePostcards() {
        this.cards = [];
        if (MINI) return;      // (no postcards in the Mini edition)
        const rng = new Rng(2024);
        const tex = postcardTexture();
        const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.55, side: THREE.DoubleSide, roughness: 0.5 });
        const geo = new THREE.PlaneGeometry(1.2, 0.8);
        const L = this.world.content.landmarks;
        const specials = [L.tower, L.clock, L.wheel, L.fountain, L.stacks, L.control, L.lookout, L.sign].filter(Boolean);
        for (let d = 0; d < 8; d++) {
            const ds = DISTRICTS[d];
            const spots = [];
            const sp = specials.find((s) => this.plan.districtNear(s.x, s.z) === d);
            if (sp) { const k = this.kerbSpot(sp.x + 15, sp.z + 15); if (k) spots.push(k); }
            for (let tries = 0; spots.length < 5 && tries < 300; tries++) {
                const x = ds.seed[0] + rng.float(-420, 420) * ds.w, z = ds.seed[1] + rng.float(-320, 320) * ds.w;
                if (this.plan.district(x, z) !== d) continue;
                const k = this.kerbSpot(x, z);
                if (!k) continue;
                if (spots.some((s) => Math.hypot(s.x - k.x, s.z - k.z) < 140)) continue;
                // on the pavement, not in the road
                const cls = ROAD_BY_ID[k.edge.cls];
                const A = this.plan.nodes[k.edge.a], B = this.plan.nodes[k.edge.b];
                const dx = (B.x - A.x) / k.edge.len, dz = (B.z - A.z) / k.edge.len;
                const off = cls.width / 2 + Math.max(1.2, cls.walk * 0.5);
                const px = A.x + (B.x - A.x) * k.t - dz * off, pz = A.z + (B.z - A.z) * k.t + dx * off;
                spots.push({ x: px, z: pz });
            }
            spots.forEach((s, i) => {
                const id = d * 5 + i;
                const y = this.world.groundAt(s.x, s.z, 200) + 1.3;
                const m = new THREE.Mesh(geo, mat);
                m.position.set(s.x, y, s.z);
                this.group.add(m);
                this.cards.push({ id, x: s.x, y, z: s.z, mesh: m, district: d });
            });
        }
        this.cardMat = mat;
    }

    updateCards(dt) {
        const g = this.game, P = g.playerPos();
        const t = g.realTime;
        for (const c of this.cards) {
            const got = g.progress.postcards.includes(c.id);
            c.mesh.visible = !got;
            if (got) continue;
            c.mesh.rotation.y = t * 1.8 + c.id;
            c.mesh.position.y = c.y + Math.sin(t * 2 + c.id) * 0.15;
            if (Math.abs(P.x - c.x) < 3.2 && Math.abs(P.z - c.z) < 3.2 && Math.abs(P.y - c.y) < 4) {
                g.progress.postcards.push(c.id);
                g.money += usd('reward', 100);   // (round 31: 2026 dollars, prices.js)
                const inD = this.cards.filter((k) => k.district === c.district && g.progress.postcards.includes(k.id)).length;
                g.ui.big('POSTCARD', 1.8);
                g.ui.message(`${DISTRICTS[c.district].name}: ${inD}/5  (${g.progress.postcards.filter((id) => id < 40).length}/40)  +${money(usd('reward', 100))}${inD === 5 ? `  District complete! +${money(usd('reward', 500))}` : ''}`, 3.5);
                if (inD === 5) g.money += usd('reward', 500);
                if (g.audio) g.audio.cash();
                g.autosaveSoon('postcard');
            }
        }
    }

    // ------------------------------------------------------------------ frame
    update(dt, game) {
        const P = game.playerPos();
        // pulse the markers
        const k = 0.85 + 0.15 * Math.sin(game.realTime * 4);
        // (round 31: no Map iterator made every frame)
        if (this.beamMats) { this._beamK = 0.16 - 0.09 * game.world.sky.dusk; this.beamMats.forEach(this._beamFn || (this._beamFn = (m) => { m.uniforms.uK.value = this._beamK; })); }
        this.cullMarkers(dt, P);
        const on = this.markersOn !== false;
        for (const m of this.markers) {
            if (!m.fare) { const near = Math.abs(P.x - m.x) < RING_NEAR && Math.abs(P.z - m.z) < RING_NEAR; if (near !== m.near) { m.near = near; m.ring.visible = on && !m.hidden && near && !m.culled; } }
            if (m.ring.visible) m.ring.scale.setScalar(m.r * k);
        }
        this.updateCards(dt);
        if (this.county) this.county.update(dt);
        if (this.map) this.map.update(dt);
        if (this.keys) this.keys.update(dt);
        this.updateStunts(dt);
        this.gpsTarget = null;
        if (this.current) {
            if (this.current.kind === 'race') this.updateRace(dt);
            else if (this.current.kind === 'taxi') this.updateTaxi(dt);
            else if (this.current.update) this.current.update(dt);
        } else {
            this.checkpointMesh.visible = false; this.nextGate.visible = false;
            game.ui.mission(null);
            // which marker are we in?
            let inM = null;
            for (const m of this.markers) {
                if (m.hidden || m.fare) continue;
                if (Math.hypot(P.x - m.x, P.z - m.z) < m.r + 1 && Math.abs(P.y - m.y) < 6) { inM = m; break; }
            }
            this.inMarker = inM;
            if (inM && inM.use) {
                // a shop: walked into, not driven into
                // (not while a crime wants E here: a lock being picked, a door that can be picked
                // or kicked in; and a marker whose use() says false took nothing, so E goes on to the crimes)
                const C = game.crimes, crimeWants = !!(C && (C.busy() || C.freeze || (C.burglary && C.burglary.at)));
                if (game.mode === 'foot' && !crimeWants) { game.ui.hint(inM.hint || ''); if (game.input.edges.has('start') && inM.use() !== false) game.input.consume('start'); }
                else if (game.mode !== 'foot') game.ui.hint(inM.hintDrive || '');
            } else if (inM && game.mode === 'drive') {
                const best = inM.race ? ` (best ${game.progress.races[inM.race.id] ? fmt(game.progress.races[inM.race.id]) : 'none'})` : '';
                const txt = inM.hintDrive ? inM.hintDrive + best : inM.type === 'race' ? `E: race "${inM.race.name}"${best}` : inM.type === 'taxi' ? 'E: start a taxi shift' : inM.type === 'garage' ? (inM.workshop ? '' : `E: ${inM.name} (tuning)`) : '';
                if (txt) game.ui.hint(txt);
                if (game.input.consume('start')) {
                    if (inM.onStart) inM.onStart();
                    else if (inM.type === 'race') this.startRace(inM.race);
                    else if (inM.type === 'taxi') this.startTaxi();
                    // (round 30) a car is customised only inside: drive in through the garage's door (game/workshop.js)
                    else if (inM.type === 'garage' && game.garage && !inM.workshop) game.garage.open(inM);
                }
            } else if (inM && game.mode === 'foot' && (inM.type === 'race' || inM.type === 'taxi' || inM.type === 'garage')) {
                game.ui.hint('Bring a car here');
            } else if (!inM && this.map) this.map.idle(game, P);
        }
        // the way to the activity's target: game.nav finds the route, draws it on the
        // maps and gives the directions; it is cleared when the activity ends
        const tgt = this.gpsTarget;
        if (tgt !== this.navTarget) {
            this.navTarget = tgt;
            if (tgt) game.nav.setWaypoint(tgt.x, tgt.z, this.gpsLabel || 'Objective', { objective: true, beam: false, quiet: true, radius: 5 });
            else game.nav.clear('objective');
        }
    }

    endActivity(msg) {
        const g = this.game;
        if (this.current && this.current.onEnd) { try { this.current.onEnd(); } catch (e) { console.warn(e); } }
        if (this.current && this.current.passenger && g.peds) { const i = g.peds.list.indexOf(this.current.passenger); if (i >= 0) g.peds.remove(i); }
        // a fare still on board gets out and walks off; if the car is moving or gone, or he
        // was still on his way to the door, he is simply no longer there
        const sq = g.people && g.people.seq, fare = sq && sq.passenger;
        if (fare) {
            const car = this.current && this.current.car;
            if (car && g.vehicles.includes(car) && car.speed < 2.5 && !(fare.runner && !fare.runner.over)) sq.fare(car, false);
            if (sq.passenger === fare) { if (fare.runner) fare.runner.finish(true); g.people.release(fare); sq.passenger = null; }
        }
        this.current = null;
        this.fareMarker.hidden = true;
        this.setMarkersVisible(true);
        this.fareMarker.ring.visible = false; this.fareMarker.beam.visible = false;
        this.checkpointMesh.visible = false; this.nextGate.visible = false;
        g.ui.mission(null);
        if (msg) g.ui.message(msg, 3);
    }

    blips(out) {
        if (this.current && this.current.kind === 'race') {
            const c = this.current, cp = c.race.checkpoints[c.idx];
            if (cp) out.push({ x: cp.x, z: cp.z, color: '#ff8a3c', size: 6, edge: true, cat: 'objective', label: `Checkpoint ${c.idx + 1}`, kind: `race checkpoint (${c.idx + 1} of ${c.race.checkpoints.length})` });
            return;
        }
        if (this.current && this.current.blips) { this.current.blips(out); return; }
        if (this.current && this.current.kind === 'taxi') {
            const t = this.current.stage === 'pickup' ? this.current.pick : this.current.drop;
            if (t) out.push({ x: t.x, z: t.z, color: '#ffc23a', size: 6, edge: true, cat: 'objective', label: this.current.stage === 'pickup' ? 'Passenger' : 'Drop-off', kind: this.current.stage === 'pickup' ? 'taxi job: pick up here' : 'taxi job: drop off here' });
            return;
        }
        // (the kind of place, an icon and a name: the big map's legend and its pointer use them)
        for (const m of this.markers) {
            if (m.hidden || m.fare) continue;
            const k = m.kindInfo || KIND[m.type] || KIND.other;
            // (one blip kept on each marker, not a new object for each of hundreds ten times a second)
            const b = m.blip || (m.blip = { size: 4.5 });
            b.x = m.x; b.z = m.z; b.color = k.color; b.cat = k.cat; b.icon = k.icon; b.label = m.race ? m.race.name : m.name || k.name; b.kind = k.kind;
            out.push(b);
        }
        const P = this.game.playerPos(), got = this.game.progress.postcards;
        for (const c of this.cards) if (Math.abs(c.x - P.x) < 300 && Math.abs(c.z - P.z) < 300 && !got.includes(c.id)) out.push({ x: c.x, z: c.z, color: '#ffe066', size: 2.5, cat: 'card', label: 'Postcard', kind: 'collectible: walk over it to collect' });
        if (this.county) this.county.blips(out);
        if (this.map) this.map.blips(out);
        if (this.keys) this.keys.blips(out);
    }

    legend() {
        return '<span style="color:#ff8a1a">&#9679;</span> races &nbsp; <span style="color:#ffc837">&#9679;</span> taxi &nbsp; <span style="color:#00abeb">&#9679;</span> garages &nbsp; <span style="color:#ff4fa0">&#9679;</span> motorbikes &nbsp; <span style="color:#2ad8c8">&#9679;</span> boats &nbsp; <span style="color:#f0f0ff">&#9679;</span> aircraft &nbsp; <span style="color:#b07cff">&#9679;</span> Harbor Arms (guns) &nbsp; <span style="color:#ffe066">&#9679;</span> postcards nearby &nbsp; ';
    }
}

function rampKey(x, z) { return (Math.floor(x / 32) + 2048) * 4096 + Math.floor(z / 32) + 2048; }

export function fmt(t) {
    const m = Math.floor(t / 60), s = t - m * 60;
    return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

function stripeTexture() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1a1a1a'; ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#ffc837';
    for (let k = -64; k < 128; k += 32) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + 16, 0); ctx.lineTo(k + 16 - 64, 64); ctx.lineTo(k - 64, 64); ctx.fill(); }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

function postcardTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 170;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 170);
    g.addColorStop(0, '#00ABEB'); g.addColorStop(0.6, '#7fd6f5'); g.addColorStop(0.61, '#051A53'); g.addColorStop(1, '#0a2a78');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 170);
    ctx.fillStyle = '#FFC837'; ctx.beginPath(); ctx.arc(190, 70, 26, 0, 7); ctx.fill();
    ctx.fillStyle = '#051A53';
    for (let i = 0; i < 9; i++) { const h = 20 + ((i * 37) % 60); ctx.fillRect(20 + i * 18, 104 - h, 14, h); }
    ctx.lineWidth = 8; ctx.strokeStyle = '#ffffff'; ctx.strokeRect(4, 4, 248, 162);
    ctx.font = '900 22px sans-serif'; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.fillText('PORT MERIDIAN', 128, 150);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    void makeTextTexture;
    return t;
}
