// The world assembled: plan, content, city meshes, sky, weather, water, landmarks, and
// the questions everything else asks of it (how high is the ground here, what is in my
// way, which district is this).

import * as THREE from 'three';
import { Plan, D, DISTRICTS, COUNTIES, LAKE } from './plan.js';
import { populate, PROP } from './lots.js';
import { City, fullRadius, silRadius } from './city.js';
import { Sky, Weather } from './sky.js';
import { Water } from './water.js';
import { Landmarks, prepareLandmarks } from './landmarks.js';
import { Rain } from './rain.js';
import { FarCull } from './farcull.js';
import { pbrSky } from './pbr/hooks.js';
import { DynamicWeather } from './weather/weather.js';
import { MIAMI_SEA, MIAMI, toGame, cityWaterName } from './miami/consts.js';
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import { waterName } from './keys/keysplan.js';
import { KeysBridges } from './keys/bridges.js';
import { MINI, inMini } from '../core/edition.js';

const yieldFrame = () => new Promise((r) => setTimeout(r, 0));

export class World {
    constructor(renderer, scene, quality, seed = 1) {
        this.renderer = renderer;
        this.scene = scene;
        this.quality = quality;
        this.seed = seed;
        this.time = 0;
        this._n = new THREE.Vector3();
    }

    async build(progress) {
        const t0 = performance.now();
        const steps = [];
        const mark = (name) => { steps.push(`${name} ${(performance.now() - t0).toFixed(0)}ms`); };
        progress(0.05, 'Shaping the land');
        await yieldFrame();
        this.plan = new Plan(this.seed);
        this.plan.build();
        mark('plan');
        progress(0.2, 'Laying out the streets and the blocks');
        await yieldFrame();
        // (the static content and the means to build any chunk of the land: world/lots.js)
        this.content = populate(this.plan, this.seed, { treeDensity: this.quality.name === 'low' ? 0.55 : 1 });
        // (the Mini edition: no spot of the map outside the island's bounds)
        if (MINI) for (const k of Object.keys(this.content.spots)) this.content.spots[k] = this.content.spots[k].filter((s) => inMini(s.x, s.z));
        // (round 21) another city: where a new game starts and the title screen looks (a street near the city's start point)
        if (CITYMAP) {
            const st = CITY_DEF.start || CITY_DEF.districts[0], p = toGame(st.lat, st.lon), nr = this.plan.nearestRoad(p[0], p[1], 800);
            const x = nr ? nr.x : p[0], z = nr ? nr.z : p[1];
            this.content.cityStart = { x, z, y: this.plan.heightAt(x, z) };
        }
        prepareLandmarks(this.content, this.plan);
        // (the landmarks' own buildings: always made in the same order, so their ids are stable too)
        { let k = 0; for (const b of this.content.boxes) if (b.id === undefined) { b.id = 0x5000000 + k++; b.lot = -1; } }
        mark('content');
        progress(0.35, 'Painting facades, signs and roads');
        await yieldFrame();
        this.city = new City(this.plan, this.content, this.renderer, this.scene, this.quality);
        const prog = { textures: [0.5, 'Building the ground'], ground: [0.6, 'Raising the buildings'], buildings: [0.7, 'Roofs, tanks and containers'], details: [0.8, 'Planting trees'], streets: [0.88, 'Street lamps and signs'] };
        this.city.build((k) => { if (prog[k]) progress(prog[k][0], prog[k][1]); });
        // the land round where the title screen looks, before the first frame
        { const t = this.content.landmarks.tower || this.content.cityStart || { x: 0, z: 600 }; const c = this.city; c.stream.update(t.x, t.z, fullRadius(this.quality), silRadius(this.quality), 1e9); for (const f of c.fields) f.update(t.x, t.z, true); }
        this.content.forgetGrounds();
        this.stream = this.city.stream;
        mark('city');
        await yieldFrame();
        this.sky = new Sky(this.scene, this.quality);
        pbrSky(this.sky);
        this.weather = new Weather();
        this.water = new Water(this.plan, this.scene, this.sky.uniforms, this.quality);
        this.landmarks = new Landmarks(this.scene, this.content, this.plan);
        this.registerSeen();
        // what is not built by chunk is left out beyond the old reach of the camera (farcull.js);
        // the game adds its own (markers, rental cars) and sets farKeep to the player's vehicle
        this.farCull = new FarCull();
        this.farCull.watch(this.landmarks.group);
        this.farKeep = null;
        // the Florida Keys' bridges (world/keys/bridges.js)
        this.keysBridges = MINI ? null : new KeysBridges(this.scene, this.plan, this.city.colliders, this.farCull);     // (not in the Mini edition: no Keys)
        this.rain = new Rain(this.scene, { low: 2500, medium: 5000, high: 8000, ultra: 12000 }[this.quality.name] || 6000);
        this.lastCam = new THREE.Vector3();
        this.weather.onLightning = () => {
            const d = this.rain.strike(this.lastCam);
            if (this.onThunder) this.onThunder(d);
        };
        // the weather as a simulation (world/weather/): it answers to the old Weather's names
        this.weather = new DynamicWeather(this);
        this.weather.cover.install(this.scene);
        // (the terrain's chunks are made as the camera comes near: their one material is not in the scene yet)
        const tm = this.city.terrain && this.city.terrain.material;
        if (tm && tm.isMeshStandardMaterial && !tm.userData.wxCover) this.weather.cover.patch(tm);
        this.colliders = this.city.colliders;
        this.platforms = this.content.platforms || [];
        mark('sky+water+landmarks');
        progress(0.95, 'Opening the harbour');
        await yieldFrame();
        this.buildLog = steps;
        return this;
    }

    // Ground height under (x, z) for something at height y (platforms like the pier
    // count when they are not far above y).
    groundAt(x, z, y = 1e9) {
        let h = this.plan.heightAt(x, z);
        // (round 20, drive: by index. This is asked thousands of times a frame, and `for...of` made an iterator each time
        // wherever the call was not compiled into its caller: the "next" and "values" at the top of the allocation profile)
        const pf = this.platforms;
        for (let k = 0; k < pf.length; k++) {
            const p = pf[k];
            if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
            const t = (z - p.z0) / (p.z1 - p.z0);
            const ph = p.y0 + (p.y1 - p.y0) * t;
            if (ph > h && ph < y + 1.2) h = ph;
        }
        // the Keys' bridges (world/keys/: a deck counts when it is not far above y, so a boat
        // passes under one)
        if (CITYMAP || z > -800) { const dk = this.plan.deckAt(x, z, y); if (dk > h && dk < y + 1.2) h = dk; }
        // inside an open building: its floors and stairs (world/interiors)
        if (this.interiors && this.interiors.list.length) h = this.interiors.groundAt(x, z, y, h);
        // inside a walk-in bank: its floors, stairs and vault level (world/interiors/banks.js; only while one is open)
        if (this.banks && this.banks.on) h = this.banks.groundAt(x, z, y, h);
        return h;
    }
    normalAt(x, z, out, y = 1e9) {
        const e = 1.5;
        const hx = this.groundAt(x + e, z, y) - this.groundAt(x - e, z, y);
        const hz = this.groundAt(x, z + e, y) - this.groundAt(x, z - e, y);
        return out.set(-hx, 2 * e, -hz).normalize();
    }
    // (the sea and the lake as they stand now: a storm surge or a flood raises them)
    waterLevelAt(x, z) {
        // (round 22, a city) no water in a cutting or a tunnel dug below the water's level on land; nor in a tunnel under
        // the river while the player is down in one (tubeDry: game/game.js sets it each frame)
        if (CITYMAP && this.plan.lowIdx) { const lw = this.plan.lowAt(x, z); if (lw === 1 || (lw === 2 && this.tubeDry)) return -1000; }
        const rise = this.weather && this.weather.seaRise ? this.weather.seaRise : 0;
        const dx = x - LAKE.x, dz = z - LAKE.z;
        const sea = dx * dx + dz * dz < (LAKE.r + 20) ** 2 ? LAKE.level + rise * 0.6 : rise;
        // (a flood inland is its own sheet of water: game/disasters/flood.js)
        const fl = this.weather && this.weather.flood;
        return fl ? Math.max(sea, fl.levelAt(x, z)) : sea;
    }
    // (and as they are on the map, whatever the weather)
    baseWaterLevelAt(x, z) {
        if (CITYMAP && this.plan.lowIdx) { const lw = this.plan.lowAt(x, z); if (lw === 1 || (lw === 2 && this.tubeDry)) return -1000; }      // (round 22: as waterLevelAt)
        const dx = x - LAKE.x, dz = z - LAKE.z;
        if (dx * dx + dz * dz < (LAKE.r + 20) ** 2) return LAKE.level;
        return 0;
    }
    districtName(x, z) {
        const d = this.plan.districtNear(x, z);
        if (d === D.SEA) return CITYMAP ? cityWaterName(x, z) : (this.plan.miami && z > MIAMI.z0 - 400 ? MIAMI_SEA : waterName(x, z)) || 'Biscayne Bay';
        return DISTRICTS[d].name;
    }
    // What the game's other systems read as `world.content.boxes`, `.trees` and `.props`
    // (crime places, fire, characters' benches): lists that only grow, of everything that
    // has come into full detail so far (and the static content), each thing once however
    // often its chunk is built again (buildings by id, trees and benches by place). The
    // lists the city itself was built from are left as they were. Trees are kept up to
    // 150,000 and of the props only benches, so that a long drive through the forest does
    // not fill the memory.
    registerSeen() {
        const C = this.content;
        const boxes = C.boxes.slice(), trees = C.trees.slice(), props = C.props.slice();
        const seenB = new Set(boxes.map((b) => b.id)), seenT = new Set(), seenP = new Set();
        const at = (o) => (Math.round(o.x * 2) + 40000) * 80000 + (Math.round(o.z * 2) + 40000);
        const add = (ch) => {
            for (const b of ch.boxes) if (!seenB.has(b.id)) { seenB.add(b.id); boxes.push(b); }
            if (trees.length < 150000) for (const t of ch.trees) { const k = at(t); if (!seenT.has(k)) { seenT.add(k); trees.push(t); } }
            for (const p of ch.props) if (p.type === PROP.BENCH) { const k = at(p); if (!seenP.has(k)) { seenP.add(k); props.push(p); } }
        };
        C.boxes = boxes; C.trees = trees; C.props = props;
        for (const ch of this.city.live.values()) if (ch.key !== 'static') add(ch);
        this.city.listeners.push({ add: (ch) => { if (ch.key !== 'static') add(ch); }, remove() {} });
    }

    // The county of a spot: 0 Meridian (urban), 1 Brightwater (suburban), 2 Cedar Fork
    // (rural); -1 far out at sea.
    countyAt(x, z) { return this.plan.county(x, z); }
    countyName(x, z) { const c = this.plan.county(x, z); return c < 0 ? '' : COUNTIES[c].name; }
    // What kind of place a spot is, and the lots of some kind round a spot (see lots.js):
    // for placing things by rule, not by coordinate.
    describe(x, z) { return this.content.describe(x, z); }
    lotsNear(x, z, r, pred, max) { return this.content.lotsNear(x, z, r, pred, max); }
    // The places for neon signs within r metres of a spot, in the chunks in full detail
    // (world/districts/: clubs, bars, hotels, diners, motels; each { x, y, z, rot, w, h,
    // id (the building's id), kind }; the building's flags have bit 4 set).
    nightlifeNear(x, z, r, out = []) {
        for (const ch of this.city.live.values()) {
            const list = ch.nightlife;
            if (!list || (ch.cx - x) ** 2 + (ch.cz - z) ** 2 > (r + ch.rad) ** 2) continue;
            for (const n of list) if ((n.x - x) ** 2 + (n.z - z) ** 2 < r * r) out.push(n);
        }
        return out;
    }
    // How busy a spot is, 0..1: traffic and people follow the county.
    busy(x, z, what = 'traffic') { const c = this.plan.county(x, z); return c < 0 ? 1 : COUNTIES[c][what]; }
    // Can a car be put down here (a saved game from an older map may be out at sea)?
    onLand(x, z) {
        if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
        // (a deck over the water counts, as it does for groundAt: a car saved on the pier is on land)
        return this.groundAt(x, z) > this.waterLevelAt(x, z) + 0.4 && !!this.plan.nearestRoad(x, z, 500);
    }

    // Everything round (x, z) built now (behind the loading screen), and the streaming held
    // there until focus(null): the title screen keeps the land where the game will begin.
    focus(x, z) {
        const c = this.city;
        if (x === null || x === undefined) { c.focus = null; return; }
        c.focus = { x, z };
        c.stream.update(x, z, fullRadius(this.quality), silRadius(this.quality), 1e9);
        for (const f of c.fields) f.update(x, z, true);
    }

    update(dt, camPos, hour, quality) {
        const P = this.perf;
        let pt = P ? P.now() : 0;
        this.time += dt;
        this.weather.update(dt, camPos, hour);
        // (the weather has a lap of its own in the profiler: the sky's was mostly the weather's)
        if (P) pt = P.lap('weather', pt);
        this.sky.setHour(hour);
        this.sky.update(dt, this.time, this.weather, camPos, quality);
        if (P) pt = P.lap('sky', pt);
        this.water.update(dt, this.time, camPos, this.sky, this.weather);
        if (P) pt = P.lap('water', pt);
        this.city.perf = P;
        this.city.update(dt, camPos, this.sky, this.weather);     // (laps of its own: streaming, instances, terrain...)
        if (P) pt = P.now();
        this.landmarks.update(dt, this.time, hour, this.sky.dusk);
        if (this.keysBridges) this.keysBridges.update(this.sky.night, camPos, Math.max(2500, quality.drawDistance * 4));
        // (round 22, a city) down in a tunnel under the river: no water there for whatever asks (waterLevelAt), and the water's surface is not drawn
        // (where the player is, not the camera: the camera is kept above the water until there is none; game.js sets tubeAt)
        if (CITYMAP && this.plan.lowIdx) { const p = this.tubeAt || camPos, dry = p.y < -0.5 && this.plan.lowAt(p.x, p.z) === 2; if (dry !== !!this.tubeDry) { this.tubeDry = dry; if (this.water && this.water.mesh) this.water.mesh.visible = !dry; } }
        this.farCull.update(camPos, quality.drawDistance * 1.6, this.farKeep);
        this.lastCam.copy(camPos);
        this.rain.update(dt, this.time, camPos, this.weather, 1 - this.sky.night * 0.8);
        if (P) pt = P.lap('landmarks and rain', pt);
        this.weather.after(dt, this.time, camPos, this);
        if (P) pt = P.lap('weather', pt);
        this.sky.updateEnvironment(this.renderer, this.scene, dt, false, this.weather.id);
        if (P) P.lap('reflection probe', pt);
    }
}
