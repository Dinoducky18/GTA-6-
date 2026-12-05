// The weather the world shows: the simulation (sim.js) read at the camera every frame
// and turned into what the sky, the fog, the rain, the roads and the sea are drawn with.
//
// It stands where world/sky.js's Weather class stood and answers to the same names
// (cloud, overcast, rain, fog, wind, wet, flash, mode, setting, id, set()), so the sky,
// the water, the roads and the sound read it as before. New beside those:
//   temp, humidity, pressure, windSpeed (m/s), windX / windZ (the way it blows),
//   snow, hail, dust, haze, thunder (0..1), visibility (m), kind, label,
//   puddle, snowDepth (cm), ice, gripK (what the tyres get), smoke (set by a wildfire),
//   sim (the simulation: sim.sample(x, z), sim.forecast(x, z, 24), sim.groundAt(x, z, out)),
//   cover (snow, burn and outage maps: cover.js), strikes (lightning, for whoever listens).
// The setting (settings.weather) is 'auto' or one of KIND_IDS; 'auto' lets the sim run.

import * as THREE from 'three';
import { WORLD } from '../plan.js';
import { buildZones, ZONE } from '../pbr/zones.js';
import { WeatherSim, KIND_LABEL, KIND_ALIAS, FIXED, compassOf, makeSample } from './sim.js';
import { Precip } from './precip.js';
import { Cover } from './cover.js';
import { setLeafSeason, setCitySeason } from '../foliage.js';     // (round 19; round 22: a city's seasons)
import { CITYMAP, CITY_DEF } from '../../data/cities/index.js';
import { makeSeason, seasonAt, realDayOfYear } from '../season.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _c = new THREE.Color(), _c2 = new THREE.Color();

export class DynamicWeather {
    constructor(world) {
        this.world = world;
        const plan = world.plan;
        // what kind of country each place is, from what stands and grows there
        this.zones = buildZones(world.content);
        const zones = this.zones;
        const env = {
            height: (x, z) => plan.heightAt(x, z),
            // the county (0 Meridian, 1 Brightwater, 2 Cedar Fork, -1 sea) and metres inland (the shore's fog)
            county: (x, z) => plan.county(x, z),
            inland: plan.inland ? (x, z) => plan.inland(x, z) : null,
            // dry country: open land where dry-land plants grow, or bare open land well above the shore
            dryLand: (x, z) => {
                const h = plan.heightAt(x, z);
                if (h < 1.5) return 0;
                const v = zones.vegAt(x, z), cls = zones.classAt(x, z);
                const open = cls === ZONE.OPEN ? 1 : cls === ZONE.INDUSTRIAL ? 0.6 : 0.25;
                return clamp(open * (0.35 + 1.6 * v[1] - 0.8 * v[0] - 0.5 * v[2]), 0, 1);
            },
        };
        this.bounds = { x0: WORLD.x0, z0: WORLD.z0, x1: WORLD.x1, z1: WORLD.z1 };
        // (round 22) a city's calendar starts on today's date, so its season is the season outside the player's window;
        // ?doy=<0..364> in the address starts it on another day (the tests, pictures). Miami keeps its own calendar.
        let doy0;
        if (CITYMAP) {
            doy0 = realDayOfYear();
            try { const m = typeof location !== 'undefined' && /[?&]doy=(\d+)/.exec(location.search || ''); if (m) doy0 = Number(m[1]) % 365; } catch (e) { /* no address to read */ }
        }
        this.sim = new WeatherSim({ bounds: this.bounds, seed: (world.seed || 1) * 31 + 7, env, doy0 });
        this.seasonState = makeSeason();      // (round 22: the game's `game.season`, world/season.js)
        this.cityWx = CITYMAP ? (CITY_DEF.weather || {}) : null;
        this.readSeason();
        this.sim.onStrike = (x, z) => this.strike(x, z);
        this.cover = new Cover(this.bounds, this.sim);
        this.precip = new Precip(world.scene, world.quality);
        this.setting = 'auto'; this.applied = 'auto';
        this.season = 'auto';
        this.mode = 'clear'; this.kind = 'clear'; this.label = 'Clear';
        this.cloud = 0.22; this.overcast = 0; this.rain = 0; this.fog = 0; this.wind = 0.2; this.wet = 0; this.flash = 0;
        this.flashLight = 0; this.flashT = 0; this.flashPeak = 0; this.flashLightPeak = 0;
        this.snow = 0; this.hail = 0; this.dust = 0; this.haze = 0; this.thunder = 0; this.smoke = 0; this.whiteout = 0;
        this.temp = 15; this.humidity = 0.5; this.pressure = 1013; this.windSpeed = 3; this.windX = 1; this.windZ = 0; this.visibility = 20000;
        this.puddle = 0; this.snowDepth = 0; this.ice = 0; this.gripK = 1; this.dry = 0.3;
        this.here = makeSample(); this.ground = { wet: 0, puddle: 0, snow: 0, ice: 0, dry: 0.3, rainAcc: 0 };
        this.id = 0; this.idKey = -1; this.idTimer = 0;
        this.lastHour = -1;
        this.onLightning = null;          // (kept for whoever set it on the old class)
        this.strikes = [];                // listeners: (x, z, dist) => {}
        this.dangers = [];                // (x, z) => 0..1, added by the disasters (see at())
        this.flood = null;                // an inland flood: { levelAt(x, z) } (game/disasters/flood.js)
        this.powerCut = 0;                // 0..1: the camera is in an area without power
        this.seaRise = 0;                 // metres the water stands above its level (storm surge, flood)
        this.effectsK = 1;
        this.cam = new THREE.Vector3();
        this.first = true;
    }

    // (round 22) The season on the weather's calendar, and what follows from it outside the shaders: the snow that lies
    // by the season, the sun's path. Miami: the state is filled (summer all year) and nothing reads it.
    readSeason() {
        const st = seasonAt(this.sim.syn.doy, this.cityWx, this.seasonState);
        this.sim.snowFloor = st.snowCover;
        const sky = this.world.sky;
        if (sky && st.light) sky.dec = st.dec;
        return st;
    }

    // The old interface: hold a kind of weather (instant: at once, ground and all).
    set(mode, instant = false) {
        mode = KIND_ALIAS[mode] || mode;
        this.applied = mode;
        this.sim.hold(mode === 'auto' ? null : mode, instant);
        if (instant) { this.first = true; this.read(0, this.cam, this.sim.hour); }
    }

    // What other code asks to decide how something behaves in the weather (animals, say):
    // the weather at any place on the map, near or far, as plain numbers.
    //   rain, snow, hail, fog, dust 0..1 · wind m/s and its direction (windX, windZ) · temp in C
    //   visibility in metres · snowDepth in cm · wet, ice 0..1 · thunder 0..1 · kind (a name)
    //   danger 0..1: how much a creature there should want to be somewhere else (a storm
    //   overhead, a gale, hail, deep cold, and any disaster that reaches the place)
    at(x, z, out = {}) {
        const sim = this.sim, o = sim.sample(x, z, this._at || (this._at = makeSample())), g = sim.groundAt(x, z, this._atg || (this._atg = {}));
        out.rain = o.rain; out.snow = o.snow; out.hail = o.hail; out.fog = o.fog; out.dust = o.dust; out.thunder = o.thunder;
        out.wind = o.wind; out.windX = o.wx; out.windZ = o.wz; out.temp = o.temp; out.humidity = o.humidity; out.visibility = o.visibility;
        out.snowDepth = g.snow; out.wet = g.wet; out.ice = g.ice; out.kind = o.kind;
        let d = Math.max(o.thunder * 0.6, o.hail * 0.8, clamp((o.wind - 14) / 20, 0, 1), o.dust * 0.5, clamp((-8 - o.temp) / 15, 0, 0.6), clamp((g.snow - 25) / 40, 0, 0.5));
        for (let i = 0; i < this.dangers.length; i++) d = Math.max(d, this.dangers[i](x, z));
        out.danger = clamp(d, 0, 1);
        return out;
    }

    // Lightning at a place: the flash by its distance, the bolt, the thunder after it.
    strike(x, z) {
        const d = Math.hypot(x - this.cam.x, z - this.cam.z);
        // the flash: the sky and the clouds by the distance; the ground (the light on the
        // city) only from a strike within a kilometre and a half. A strike is a stroke and a
        // weaker return stroke a tenth of a second later (flashes() below draws the shape).
        if (d < 7000) {
            this.flashPeak = Math.max(this.flashT > 0 ? this.flashPeak : 0, clamp(1.1 - d / 4000, 0.08, 1));
            this.flashLightPeak = Math.max(this.flashT > 0 ? this.flashLightPeak : 0, clamp(1 - d / 1500, 0, 1) ** 2);
            this.flashT = 0.001;
        }
        const world = this.world;
        if (d < 4500 && world.rain) {
            const rain = world.rain, pts = [];
            const gy = world.plan.heightAt(x, z);
            let px = x + (Math.random() - 0.5) * 120, pz = z + (Math.random() - 0.5) * 120, py = gy + 420;
            const steps = 14;
            for (let i = 1; i <= steps; i++) {
                const u = i / steps;
                const nx = x + (px - x) * (1 - u) * 0.9 + (Math.random() - 0.5) * 34 * (1 - u), nz = z + (pz - z) * (1 - u) * 0.9 + (Math.random() - 0.5) * 34 * (1 - u), ny = gy + 420 * (1 - u);
                pts.push(px, py, pz, nx, ny, nz);
                if (i < steps - 2 && Math.random() < 0.3) pts.push(nx, ny, nz, nx + (Math.random() - 0.5) * 70, ny - 45, nz + (Math.random() - 0.5) * 70);
                px = nx; py = ny; pz = nz;
            }
            // (one buffer for every bolt: nothing is made while the game runs)
            if (!this.boltGeo) {
                this.boltGeo = new THREE.BufferGeometry();
                this.boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 40), 3));
                rain.bolt.geometry.dispose();
                rain.bolt.geometry = this.boltGeo;
            }
            const at = this.boltGeo.attributes.position, n = Math.min(pts.length, at.array.length);
            for (let i = 0; i < n; i++) at.array[i] = pts[i];
            at.needsUpdate = true;
            this.boltGeo.setDrawRange(0, n / 3);
            rain.bolt.visible = true;
            rain.boltT = 0.28;
        }
        if (d < 7000 && world.onThunder) world.onThunder(d);
        this.lastStrike = { x, z, d, t: this.sim.t };
        for (const fn of this.strikes) fn(x, z, d);
    }

    // The shape of a flash in time: up in one frame, a dip, the return stroke, then a
    // fall over a third of a second. flash lights the sky and the clouds, flashLight the
    // ground and everything on it.
    flashes(dt) {
        if (!(this.flashT > 0)) { this.flash = 0; this.flashLight = 0; return; }
        const t = this.flashT;
        this.flashT += dt;
        const k = t < 0.06 ? 1 : t < 0.1 ? 0.35 : t < 0.16 ? 0.75 : 0.75 * Math.exp(-(t - 0.16) * 9);
        this.flash = this.flashPeak * k; this.flashLight = this.flashLightPeak * k;
        if (t > 0.8) { this.flashT = 0; this.flash = 0; this.flashLight = 0; }
    }

    // Read the sim at the camera and ease the drawn values towards it.
    read(dt, camPos, hour) {
        const sim = this.sim, h = sim.sample(camPos.x, camPos.z, this.here);
        const g = sim.groundAt(camPos.x, camPos.z, this.ground);
        const k = this.first ? 1 : 1 - Math.exp(-dt / 2.5), kf = this.first ? 1 : 1 - Math.exp(-dt / 1.2);
        this.first = false;
        const to = (name, v, kk = k) => { this[name] += (v - this[name]) * kk; };
        to('cloud', h.cloud);
        to('overcast', clamp(sstep(0.55, 1, h.cloud) * 0.45 + h.precip * 0.6 + h.fog * 0.55 + h.thunder * 0.25 + h.dust * 0.3, 0, 1));
        to('rain', h.rain, kf); to('snow', h.snow, kf); to('hail', h.hail, kf);
        to('dust', h.dust); to('haze', h.haze); to('thunder', h.thunder);
        to('whiteout', sim.fix === 'blizzard' ? sim.fixW : 0);
        // what the sky's fog is thickened by: fog itself, falling snow, dust, smoke
        to('fog', clamp(Math.max(h.fog, h.snow * 0.42 + this.whiteout * 0.45, h.dust * 0.8, h.haze * 0.1, this.smoke * 0.25), 0, 1));
        to('windSpeed', h.wind, kf);
        to('temp', h.temp); to('humidity', h.humidity); to('pressure', h.pressure); to('visibility', h.visibility);
        // (the direction: ease the vector, not the angle)
        this.windX += (h.wx - this.windX) * k; this.windZ += (h.wz - this.windZ) * k;
        const wl = Math.hypot(this.windX, this.windZ) || 1; this.windX /= wl; this.windZ /= wl;
        this.wind = clamp(this.windSpeed / 20, 0, 2.2);
        this.puddle = g.puddle; this.snowDepth = g.snow; this.ice = g.ice; this.dry = g.dry;
        // roads are drawn wet while they are wet or while puddles stand on them
        // (round 22: the snow that lies by the season alone is old snow, ploughed off the carriageway: it counts for a
        // third on the road; what has fallen on top of it counts in full. No season's cover: exactly as before)
        const lying = sim.snowFloor > 0 ? Math.max(g.snow - sim.snowFloor * 0.8, g.snow * 0.3) : g.snow;
        this.wet = clamp(Math.max(g.wet, g.puddle * 0.75) * (1 - sstep(1.5, 6, lying)), 0, 1);
        // tyres: wet roads cost a fifth, hail and snow more, ice more than half
        this.gripK = (1 - 0.22 * Math.max(g.wet, g.puddle)) * (1 - 0.3 * sstep(0.5, 6, lying)) * (1 - 0.56 * g.ice) * (1 - 0.14 * this.hail);
        this.kind = h.kind;
        this.mode = (sim.fix === 'hurricane' || sim.fix === 'blizzard') && sim.fixW > 0.6 ? sim.fix : h.kind;
        if (this.smoke > 0.5 && h.precip < 0.1) this.mode = 'smoke';
        const kmh = Math.round(this.windSpeed * 3.6 / 5) * 5;
        this.label = `${KIND_LABEL[this.mode] || this.mode}  ${Math.round(this.temp)}°C  ${kmh < 10 ? 'calm' : compassOf(this.windX, this.windZ) + ' ' + kmh + ' km/h'}`;
        void hour;
    }

    update(dt, camPos, hour) {
        this.cam.copy(camPos);
        const sim = this.sim;
        // game hours gone by: read off the clock; when the clock stands still or jumps
        // (the title screen, the T and Y keys) the weather keeps its own pace
        let dH = this.lastHour < 0 ? 0 : hour - this.lastHour;
        if (dH < -12) dH += 24;
        if (!(dH > 0 && dH < 0.25)) dH = dt / 30;
        this.lastHour = hour;
        if ((KIND_ALIAS[this.setting] || this.setting) !== this.applied) this.set(this.setting, false);
        if (this.season !== sim.season) sim.season = this.season;
        sim.focus.x = camPos.x; sim.focus.z = camPos.z;
        this.flashes(dt);
        // (lightning is counted in real seconds by the sim: how many there are in a game hour now)
        if (dt > 0 && dH > 0 && dH < 0.25) sim.realPerHour = clamp(dt / dH, 5, 600);
        // (the simulation, and the band of the ground it brings up to date, ten times a game
        // second rather than every frame: what it gives moves over minutes, and it was most
        // of the 'sky' part of a frame on a laptop; what is drawn eases towards it anyway)
        if (dt > 0) {
            this.simAcc = (this.simAcc || 0) + dt; this.simH = (this.simH || 0) + dH;
            if (this.simAcc >= 0.1 || this.first) { sim.step(Math.min(this.simH, 0.05), hour); this.simAcc = 0; this.simH = 0; this.readDue = true; }
        }
        // (round 15: the ground grid a row or two every frame, by the game time owed: sim.pumpGround)
        if (sim.wet) { sim.groundPumped = true; const owed = sim.rowOwed || 0; sim.pumpGround(owed > sim.gh * 0.5 ? Math.min(8, Math.ceil(owed)) : owed > 3 ? 2 : 1); }      // (round 18: at most 8 rows a frame: more than half the grid owed (the first minute, a time skip) was worked off in one 20-40 ms lump)
        // (and what is read at the camera: when the sim moved or every few frames as the camera moves)
        this.readT = (this.readT || 0) + dt;
        if (this.readDue || this.first || this.readT >= 0.1 || dt <= 0) { this.read(this.readT || dt, camPos, hour); this.readT = 0; this.readDue = false; }
        // the sky's reflections are drawn again when the look of the sky has changed enough,
        // and not more often than every few seconds
        this.idTimer -= dt;
        const key = Math.round(this.overcast * 2) + 4 * Math.round(this.cloud * 2) + 16 * Math.round(clamp(this.snowDepth / 6, 0, 1)) + 32 * Math.round(Math.max(this.dust, this.smoke, this.whiteout) * 2);
        if (key !== this.idKey && this.idTimer <= 0) { this.idKey = key; this.id++; this.idTimer = 15; }
    }

    // After the sky, the sea and the rain have taken what they read: what they do not know.
    after(dt, time, camPos, world) {
        const sky = world.sky, u = sky.uniforms, day = 1 - sky.night;
        // rain slants with the wind as it really blows
        const rain = world.rain;
        rain.uniforms.uWind.value.set(this.windX * this.windSpeed * 1.25, this.windZ * this.windSpeed * 1.25);
        // sleet: rain drawn with the snow
        this.precip.update(dt, time, camPos, this, 1 - sky.night * 0.8, world.plan.heightAt(camPos.x, camPos.z));
        this.cover.update(dt);
        // the air: dust is tan, smoke brown, falling snow white, heat haze milky
        const fog = sky.fog;
        const tint = (r, g, b, k) => { if (k > 0.001) fog.color.lerp(_c.setRGB(r, g, b).multiplyScalar(0.12 + 0.88 * day), Math.min(1, k)); };
        const skyTint = (r, g, b, k) => {
            if (k <= 0.001) return;
            _c2.setRGB(r, g, b).multiplyScalar(0.1 + 0.9 * day);
            u.uZenith.value.lerp(_c2, Math.min(1, k)); u.uHorizon.value.lerp(_c2, Math.min(1, k * 1.1));
            u.uCloudLit.value.lerp(_c2, Math.min(1, k * 0.8)); u.uCloudDark.value.lerp(_c2.multiplyScalar(0.7), Math.min(1, k * 0.8));
        };
        tint(0.8, 0.84, 0.88, Math.max(this.snow * 0.9, this.whiteout));
        tint(0.83, 0.82, 0.76, this.haze * 0.6);
        tint(0.6, 0.47, 0.3, this.dust);
        tint(0.3, 0.24, 0.18, this.smoke * 0.9);
        skyTint(0.78, 0.8, 0.8, this.haze * 0.35);
        skyTint(0.62, 0.5, 0.34, this.dust * 0.85);
        skyTint(0.3, 0.22, 0.15, this.smoke * 0.8);
        skyTint(0.72, 0.75, 0.8, this.whiteout * 0.9);
        const dim = (1 - 0.55 * this.dust) * (1 - 0.7 * this.smoke) * (1 - 0.5 * this.whiteout);
        sky.sun.intensity *= dim;
        if (this.smoke > 0.01) sky.sun.color.lerp(_c.setRGB(1, 0.45, 0.2), this.smoke * 0.7);
        // The game's own haze (set by the sky from the draw distance) is kept and thickened,
        // never replaced; and however far the game draws, fog, dust and a whiteout hide what
        // the simulated visibility says they hide (5 % of the contrast is left at that distance).
        fog.density *= 1 + this.haze * 0.9 + this.whiteout * 3.5 + this.dust * 1.5 + this.smoke * 0.6;
        const vis = Math.min(this.visibility, this.smoke > 0.05 ? 3000 * (1 - 0.85 * this.smoke) + 150 : 1e9);
        if (vis < 12000) fog.density = Math.max(fog.density, 1.73 / Math.max(40, vis));
        // snow on the ground throws the light back up
        const cover = sstep(1, 8, this.snowDepth);
        if (cover > 0) { sky.hemi.groundColor.lerp(_c.setRGB(0.8, 0.84, 0.9).multiplyScalar(0.25 + 0.75 * day), cover * 0.8); sky.hemi.intensity *= 1 + 0.25 * cover; }
        // the sea: waves by the wind in metres a second, and the surge when there is one
        const water = world.water;
        water.uniforms.uAmp.value = Math.min(1.8, 0.55 + this.windSpeed * 0.06 + this.thunder * 0.3);
        water.uniforms.uWaterY.value = this.seaRise;
        // (a surge over the land: its waves die down over the ground, and it is the colour of mud: world/water.js)
        if (water.uniforms.uSurge) {
            water.uniforms.uSurge.value = this.seaRise > 0.15 ? 1 : 0;
            if (!this.seaCols) this.seaCols = { deep: water.uniforms.uDeep.value.clone(), shallow: water.uniforms.uShallow.value.clone() };
            const mk = clamp(this.seaRise / 1.5, 0, 1) * 0.75;
            water.uniforms.uDeep.value.copy(this.seaCols.deep).lerp(_c.setRGB(0.16, 0.15, 0.1), mk);
            water.uniforms.uShallow.value.copy(this.seaCols.shallow).lerp(_c.setRGB(0.42, 0.38, 0.27), mk);
        }
        if (water.lakeMat) water.lakeMat.uniforms.uWaterY.value = (world.lakeLevel || 0) + this.seaRise * 0.6;
        // street lamps are out where the power is (the windows are darkened by cover.js); with
        // the lamps' shaders patched (patchLamps, below) each lamp reads the areas itself
        if (world.city && !this.lampsPatched) this.patchLamps(world.city);
        if (this.powerCut > 0 && world.city && !this.lampsPatched) {
            const c = world.city, k = 1 - this.powerCut;
            if (c.glowMat) c.glowMat.uniforms.uNight.value *= k;
            if (c.poolMat) c.poolMat.uniforms.uNight.value *= k;
        }
        // trees: leaves move faster the harder it blows, without the jump a change of wind gave them
        const city = world.city;
        if (city && city.leafMats) {
            this.leafT = (this.leafT || 0) + dt * (0.5 + this.windSpeed * 0.16);
            const s = clamp(this.windSpeed / 20, 0, 2);
            for (const m of city.leafMats) { m.userData.uTime.value = this.leafT; if (m.userData.uWindL) m.userData.uWindL.value.set(this.windX, s, this.windZ); }
            // (round 19) the season's tint of the leaves and grass (world/foliage.js)
            if (this.sim && this.sim.syn) {
                if (this.cityWx) {
                    // (round 22) a city: autumn colour, bare trees, blossom; a bare crown throws no shadow
                    const st = this.readSeason();
                    setCitySeason(st);
                    if (city.decidCrown) city.decidCrown.castShadow = st.bare < 0.5;
                } else { setLeafSeason(this.sim.syn.doy || 135, this.season); this.readSeason(); }      // (Miami: its own tint; game.season still names the season)
            }
        }
    }

    // The street lamps' halos and pools go out area by area where the power is cut (the
    // outage areas of cover.js, read in their vertex shaders: nothing when there is none).
    patchLamps(city) {
        this.lampsPatched = true;
        const U = this.cover.uniforms.uWxOut;
        const add = (m, v) => {
            if (!m || !m.vertexShader || m.vertexShader.includes('uWxOut')) return;
            m.uniforms.uWxOut = U;
            m.vertexShader = m.vertexShader.replace('void main() {', 'uniform vec4 uWxOut[8];\nvoid main() {')
                .replace(/\}\s*$/, `    for (int i = 0; i < 8; i++) { vec4 o = uWxOut[i]; if (o.w > 0.0) ${v} *= 1.0 - o.w * smoothstep(o.z, o.z * 0.85, distance(aOff.xz, o.xy)); }\n}`);
            m.needsUpdate = true;
        };
        try { add(city.glowMat, 'vA'); add(city.poolMat, 'vFade'); } catch (e) { this.lampsPatched = false; }
        if (!city.glowMat || !city.poolMat || !city.glowMat.vertexShader.includes('uWxOut')) this.lampsPatched = false;
    }

    // ------------------------------------------------------------ for the game
    // Quality changed in play: particle counts (halved with reduced effects).
    setQuality(name, effectsK = 1) { this.effectsK = effectsK; this.precip.apply(name, effectsK); }
    // What the weather is in words, for the forecast and the radio.
    describe(o = this.here) {
        const kmh = Math.round(o.wind * 3.6 / 5) * 5;
        return `${KIND_LABEL[o.kind] || o.kind}, ${Math.round(o.temp)}°C, wind ${kmh < 10 ? 'calm' : compassOf(o.wx, o.wz) + ' ' + kmh + ' km/h'}`;
    }
}

export { KIND_LABEL, FIXED };
