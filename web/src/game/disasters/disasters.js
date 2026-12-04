// Disasters: tornado, hurricane, earthquake, flood, wildfire, blizzard. Rare by default.
//
// Each one is an object with the same life: a warning (the siren, a banner on the HUD, a
// line in the forecast), the event itself with a beginning and a peak, an aftermath in
// which the emergency services close the roads round the damage and things are put
// right again, and an end. This file is what they share:
//   - when one starts by itself (the frequency setting, and conditions in the simulated
//     weather: a tornado needs a thunderstorm, a wildfire dry heat, a blizzard frost and
//     snow, a flood long rain) and the settings' buttons that start one for testing
//   - the harm they do to what is in the game: cars (dents, parts, burst tyres through
//     the car's own crash()), parked cars and traffic (woken into physics cars first),
//     street furniture (knocked loose as a car would), trees (felled, or their crowns
//     burnt), people (knocked down, sent running), the player (health)
//   - buildings: game.destruction.damageAt(x, y, z, radius, energy, kind) and
//     game.destruction.ignite(x, y, z) are called when that system is there; without it
//     buildings stand unharmed
//   - the response: barriers across the roads into the area, an ambulance, a fire engine
//     and a patrol car from the vehicle catalogue with their lights on, people fleeing
//
// Nothing is placed by map coordinates: every disaster starts relative to the player or
// where the weather is, and reads the ground, the water level, the zone class and the
// roads of whatever map is loaded.
//
// For tests: game.disasters.trigger(kind, { x, z, warn }), .rate (time runs this much
// faster for the disasters), .active, .history (what ended, and the harm it did).

import { CITYMAP, CITY_DEF } from '../../data/cities/index.js';
import * as THREE from 'three';
import { ROAD_BY_ID, DISTRICTS } from '../../world/plan.js';
import { prebuild } from '../../vehicles/carprebuild.js';
import { isBuilt } from '../../vehicles/carbody.js';
import { liveryOf } from '../../vehicles/carinst.js';
import { SPECS } from '../../vehicles/carmodels.js';
import { Tornado, buildFunnel } from './tornado.js';
import { Hurricane, Blizzard } from './storms.js';
import { buildKit } from './hurricane_fx.js';
import { Earthquake } from './quake.js';
import { Flood, buildSheet } from './flood.js';
import { Wildfire, FireGrid } from './wildfire.js';
import { DustStorm, HotWind, Cloudburst, Snowstorm, OUTLOOK, ADVICE } from './events.js';      // (round 22: the cities' weather events)

const KINDS = { tornado: Tornado, hurricane: Hurricane, earthquake: Earthquake, flood: Flood, wildfire: Wildfire, blizzard: Blizzard };
const LABEL = { tornado: 'Tornado', hurricane: 'Hurricane', earthquake: 'Earthquake', flood: 'Flood', wildfire: 'Wildfire', blizzard: 'Blizzard',
    duststorm: 'Dust storm', cloudburst: 'Flash flood', hotwind: 'Hot dry wind', snowstorm: 'Winter storm' };
// (round 22) the weather events a city's table switches on (events.js): started like a disaster, listed apart from the
// six (kinds() stays the six: the settings' buttons and the tests count them)
const EVENTS = { duststorm: DustStorm, cloudburst: Cloudburst, hotwind: HotWind, snowstorm: Snowstorm };
// which field of a city's weather table (data/cities/<id>.js) switches each one on
const EVENT_FIELD = { duststorm: 'dust', cloudburst: 'cloudburst', hotwind: 'hotWind', snowstorm: 'snow' };
const hhmm = (h) => `${String(Math.floor(((h % 24) + 24) % 24)).padStart(2, '0')}:00`;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _y = new THREE.Vector3(0, 1, 0);
const TREE_BUCKET = 64;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// the services' vehicles from the catalogue: each role one of a few models (those that are there)
const SERVICE = { police: ['police', 'policesuv', 'policecharger', 'policetahoe'], ambulance: ['ambulance', 'ambovan'], firetruck: ['firetruck'] };
const serviceKinds = (role) => (SERVICE[role] || [role]).filter((k) => SPECS[k]);
// parked cars and traffic turned into physics cars at any one time: a physics car is some
// thirty meshes (body, wheels, lamps, doors, glass), so a handful, and only near the camera
const WAKE_CAP = { low: 4, medium: 6, high: 8, ultra: 10 };
const WAKE_RANGE = 160;

export class Disasters {
    constructor(game) {
        this.game = game;
        this.active = [];
        this.history = [];
        this.rate = 1;
        this.cooldown = 4;              // game hours before the first can start by itself
        this.checkAcc = 0;
        this.freq = 'rare';
        this.felled = [];               // trees taken down, to be put back
        // Everything a disaster draws with is made now, hidden, so that the game compiles
        // its shaders while it loads and never when a disaster starts.
        const crackMat = new THREE.MeshBasicMaterial({ color: 0x070605, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
        const warm = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), crackMat);
        warm.visible = false; game.scene.add(warm);
        // street furniture knocked loose flies as a plain mesh in the furniture's material
        // (game/debris.js), a shader of its own beside the instanced one: compiled now too
        const city = game.world.city;
        if (city && city.propMat) { const loose = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), city.propMat); loose.visible = false; loose.castShadow = true; game.scene.add(loose); }
        this.assets = { funnel: buildFunnel(game.scene), sheet: buildSheet(game.scene, game.world), crackMat, hurricane: buildKit(game.scene) };
        this.wakeLeft = 1; this.propLeft = 3; this.hitLeft = 1;      // how much of the costly work a frame may do
        this.warmT = 0;                 // (asking for the full bodies of the cars round a disaster: see warm())
        this.treeIndex();               // (some milliseconds: now, not when the first tree falls)
        game.world.weather.dangers.push((x, z) => { let d = 0; for (const a of this.active) if (a.dangerAt) d = Math.max(d, a.dangerAt(x, z)); return d; });
        this.fire = new FireGrid(game, this);
        this.response = new Response(game, this);
        this.warning = 0;
        this.shake = 0;
        // lightning that strikes dry country can start a fire; in town it can cut the power
        game.world.weather.strikes.push((x, z, d) => this.lightning(x, z, d));
        this.outages = [];              // { x, z, r, t }
        this.outageCount = 0;
        this.cuts = new Map();          // districts without power (a hurricane): id -> { x, z, r, k, on }
        this.hurricaneFreq = 'season';  // the setting: off, rare, season (the late summer and autumn), often
        this.pending = [];              // (round 22) events forecast and not yet begun: { kind, at (sim hours), opts, text }
    }
    kinds() { return Object.keys(KINDS); }
    // (round 22) the city weather events: every kind there is, and those the city being played has switched on
    eventKinds() { return Object.keys(EVENTS); }
    cityEvents() {
        const CW = (CITYMAP && CITY_DEF.weather) || {};
        const out = Object.keys(EVENTS).filter((k) => CW[EVENT_FIELD[k]] === true);
        if (CW.quake === true) out.push('earthquake');
        if (CW.tornado === true) out.push('tornado');
        return out;
    }
    // Forecast a disaster or an event `hours` game hours ahead: the weather radio says so now, the forecast beside the
    // map and the phone list it until it begins (with its own warning) at that time.
    schedule(kind, hours, opts = {}) {
        if (!(KINDS[kind] || EVENTS[kind]) || this.find(kind) || this.pending.some((q) => q.kind === kind)) return null;
        const sim = this.game.world.weather.sim, at = sim.t + hours;
        const text = (OUTLOOK[kind] || ((a) => `${LABEL[kind]} expected around ${a}`))(hhmm(sim.hour + hours));
        const q = { kind, at, opts, text, advice: ADVICE[kind] || '' };
        this.pending.push(q);
        this.cooldown = Math.max(this.cooldown, hours + 2);
        this.wx.forecast.say(`${text}. ${q.advice}`, 10);
        return q;
    }
    // what is forecast and what is on, for the phone and the radio: [{ kind, label, text, advice, level }]
    outlook() {
        const out = [];
        for (const d of this.active) if (d.kind !== 'hurricane') out.push({ kind: d.kind, label: d.label, text: d.line ? d.line() : d.label, advice: ADVICE[d.kind] || '', level: d.phase === 'aftermath' ? 1 : 2 });
        for (const q of this.pending) out.push({ kind: q.kind, label: LABEL[q.kind], text: q.text, advice: q.advice, level: 1 });
        return out;
    }
    label(k) { return LABEL[k] || k; }
    get wx() { return this.game.wx; }
    get fx() { return this.game.wx.fx; }
    applySettings() {
        const s = this.game.settings;
        this.freq = s.disasters === 'off' || s.disasters === 'often' ? s.disasters : 'rare';
        this.hurricaneFreq = ['off', 'rare', 'season', 'often'].includes(s.hurricanes) ? s.hurricanes : 'season';
    }
    // real seconds in a game hour (the length of a day setting)
    secsPerHour() { return ((this.game.settings && this.game.settings.dayMinutes) || 12) * 60 / 24; }

    // Start one. opts: { x, z (where: by default where the player is), warn (seconds of warning), natural }
    trigger(kind, opts = {}) {
        const C = KINDS[kind] || EVENTS[kind];
        if (!C) return null;
        // (round 22: the one sheet of flood water is a flood's or a cloudburst's, not both; one sky held at a time)
        if ((kind === 'cloudburst' && this.find('flood')) || (kind === 'flood' && this.find('cloudburst'))) return null;
        if (EVENTS[kind] && kind !== 'cloudburst' && this.active.some((d) => EVENTS[d.kind] && d.kind !== 'cloudburst')) return null;
        for (let i = this.pending.length - 1; i >= 0; i--) if (this.pending[i].kind === kind) this.pending.splice(i, 1);
        // one of a kind at a time
        const same = this.active.find((d) => d.kind === kind);
        if (same) return same;
        const p = this.game.playerPos();
        const d = new C(this.game, this, { x: p.x, z: p.z, ...opts });
        d.kind = kind; d.label = LABEL[kind]; d.natural = !!opts.natural;
        d.phase = 'warning'; d.t = 0;
        d.harm = { cars: 0, props: 0, trees: 0, people: 0, player: 0, buildings: 0 };
        d.warn = opts.warn ?? d.warn ?? 6;
        this.active.push(d);
        this.cooldown = this.freq === 'often' ? 6 : 36;
        if (d.announce) d.announce();
        return d;
    }
    endAll() { for (const d of this.active) d.phase = 'ending'; }
    // End one at once (the settings' buttons, before starting another of the kind).
    finish(d) {
        if (!d || d.phase === 'done') return;
        if (d.end) d.end();
        d.phase = 'done';
        const i = this.active.indexOf(d);
        if (i >= 0) this.active.splice(i, 1);
    }
    find(kind) { return this.active.find((d) => d.kind === kind) || null; }

    // ------------------------------------------------------------ every frame
    update(dt, game) {
        const w = game.world.weather;
        // start one by itself?
        const dH = dt / 30;            // (game hours at the usual length of a day; near enough for a dice roll)
        this.cooldown -= dH;
        this.checkAcc += dH;
        if (this.freq !== 'off' && this.cooldown <= 0 && !this.active.length && this.checkAcc > 0.1) {
            this.natural(this.checkAcc, w);
            this.checkAcc = 0;
        } else if (this.checkAcc > 0.1) this.checkAcc = 0;
        // (round 22) what was forecast begins at its hour
        for (let i = this.pending.length - 1; i >= 0; i--) {
            const q = this.pending[i];
            if (w.sim.t < q.at) continue;
            this.pending.splice(i, 1);
            this.trigger(q.kind, { natural: true, ...q.opts });
        }
        // (a frame's allowance: one car woken into a physics car, three things knocked loose;
        // when the tests run the disasters fast, as many as that takes)
        this.wakeLeft = this.rate > 4 ? 6 : 1; this.propLeft = this.rate > 4 ? 12 : 3; this.hitLeft = this.rate > 4 ? 12 : 1;
        this.warm(dt, game);
        // step what is going on, in slices short enough that nothing is stepped over
        let left = dt * this.rate;
        const st = this.wx.audioState;
        this.warning = 0; this.shake = 0;
        st.tornado = null; st.quake = 0; st.flood = 0; st.fire = null; st.siren = null; st.debrisExtra = 0;
        while (left > 1e-6) {
            const h = Math.min(left, 0.25);
            left -= h;
            for (let i = this.active.length - 1; i >= 0; i--) {
                const d = this.active[i];
                d.t += h;
                if (d.phase === 'warning') {
                    if (d.warnStep) d.warnStep(h, game);       // (a hurricane's build-up)
                    if (d.t >= d.warn) { d.phase = 'active'; d.t = 0; if (d.begin) d.begin(); }
                } else if (d.phase === 'active') {
                    if (d.step(h, game) === false) { d.phase = 'aftermath'; d.t = 0; if (d.settle) d.settle(); }
                } else if (d.phase === 'aftermath') {
                    if (!d.after || d.after(h, game) === false) d.phase = 'ending';
                }
                if (d.phase === 'ending') {
                    if (d.end) d.end();
                    d.phase = 'done';
                    this.active.splice(i, 1);
                    this.history.push({ kind: d.kind, harm: d.harm, at: w.sim.t });
                    if (this.history.length > 30) this.history.shift();
                    this.wx.forecast.say(`${d.label}: the emergency is over.`, 7);
                }
            }
            this.fire.step(h, game);
            this.response.step(h, game);
            this.restoreTrees(h);
            this.stepOutages(h);
        }
        // what the frame shows and sounds like
        for (const d of this.active) {
            if (d.frame) d.frame(dt, game, st);
            if (d.phase === 'warning') this.warning = 1;
            else if (d.phase === 'active' && d.sirenOn) this.warning = Math.max(this.warning, 0.6);
        }
        this.fire.frame(dt, game, st);
        this.response.frame(dt, game, st);
        st.warning = this.warning;
        // the forecast lists what is on
        const alerts = this.wx.forecast.alerts;
        alerts.length = 0;
        for (const d of this.active) alerts.push({ text: d.line ? d.line() : `${d.label} ${d.phase === 'warning' ? 'warning' : d.phase === 'aftermath' ? 'aftermath' : 'under way'}`, level: d.phase === 'aftermath' ? 1 : 2 });
        for (const q of this.pending) alerts.push({ text: q.text, level: 1 });
        if (!this.active.length && this.freq !== 'off') {
            if (w.dry > 0.7 && w.temp > 24) alerts.push({ text: 'Fire danger: extreme', level: 1 });
            if (w.ground.rainAcc > 14) alerts.push({ text: 'Flood watch for low ground', level: 1 });
        }
    }

    // The dice, once every few game minutes: which disaster the weather allows now.
    natural(dH, w) {
        const k = this.freq === 'often' ? 6 : 1, sim = w.sim, r = Math.random;
        const p = this.game.playerPos();
        const doy = sim.syn.doy;
        // (round 21) a city's weather table (data/cities/<id>.js weather) can rule a kind out: tornado, flood, snow (no blizzards), wildfire: false
        const CW = (CITYMAP && CITY_DEF.weather) || {};
        // (round 22) the events a city has switched on, each in its season and its weather, forecast two to five game
        // hours ahead (schedule): a desert city's dust in the dry, windy months and its cloudbursts in the monsoon of
        // high summer; the hot wind of autumn and winter; a snowstorm in the cold months; a tornado watch in a
        // thundery spring or autumn; earthquakes likelier where the table says so
        if (!this.pending.length) {
            const ahead = 2 + r() * 3;
            const monsoon = doy > 180 && doy < 275, windSeason = doy > 265 || doy < 70, cold = doy > 325 || doy < 80;
            if (CW.dust === true && w.dry > 0.45 && w.here.precip < 0.05 && r() < (w.windSpeed > 8 ? 0.05 : 0.012) * k * dH) return this.schedule('duststorm', ahead);
            if (CW.cloudburst === true && w.temp > 16 && r() < (monsoon ? 0.035 : 0.006) * (1 + 2 * sim.syn.unsettled) * k * dH) return this.schedule('cloudburst', ahead);
            if (CW.hotWind === true && w.here.precip < 0.05 && r() < (windSeason ? 0.04 : 0.008) * k * dH) return this.schedule('hotwind', ahead);
            if (CW.snow === true && cold && w.temp < 4 && r() < 0.035 * k * dH) return this.schedule('snowstorm', ahead);
            if (CW.tornado === true && w.temp > 14 && sim.syn.unsettled > 0.4 && (w.thunder > 0.2 || r() < 0.3) && r() < 0.03 * k * dH) return this.schedule('tornado', ahead, { warn: 18 });
            if (CW.quake === true && r() < 0.006 * k * dH) return this.trigger('earthquake', { natural: true, warn: 5 });
        }
        if (CW.tornado !== false && w.thunder > 0.5 && w.temp > 12 && r() < 0.1 * k * dH) return this.trigger('tornado', { natural: true, warn: 18 });
        if (CW.flood !== false && w.ground.rainAcc > 16 && r() < 0.12 * k * dH) return this.trigger('flood', { natural: true, warn: 25 });
        if (CW.snow !== false && w.temp < 0 && w.snow > 0.35 && r() < 0.06 * k * dH) return this.trigger('blizzard', { natural: true, warn: 30 });
        if (CW.wildfire !== false && w.dry > 0.68 && w.temp > 25 && w.here.precip < 0.05 && r() < 0.02 * k * dH) {
            const spot = this.fire.fuelSpot(p.x, p.z, 250, 800);
            if (spot) return this.trigger('wildfire', { natural: true, x: spot.x, z: spot.z, warn: 8 });
        }
        // a hurricane: its own setting (off, rare, in the season, often); the forecast warns of it a day and more ahead
        // (round 21: a city whose weather table says no hurricanes has none of its own, whatever the setting: Las Vegas, New York)
        const hf = CITYMAP && CITY_DEF.weather && CITY_DEF.weather.hurricanes === false ? 'off' : this.hurricaneFreq, hk = hf === 'often' ? 8 : hf === 'season' ? 1.5 : hf === 'rare' ? 0.5 : 0;
        const season = doy > 150 && doy < 335;
        if (hk && (season || hf === 'often') && (hf === 'often' || sim.syn.unsettled > 0.45) && w.temp > 12 && r() < 0.006 * k * hk * dH) return this.trigger('hurricane', { natural: true, buildup: hf === 'often' ? 12 : 30 });
        if (CW.quake !== false && r() < 0.0025 * k * dH) return this.trigger('earthquake', { natural: true, warn: 5 });
        return null;
    }

    lightning(x, z, d) {
        if (d > 2500) return;
        const game = this.game, w = game.world.weather, g = {};
        w.sim.groundAt(x, z, g);
        const zone = w.zones.classAt(x, z);
        // near the player what it hits can catch: a tree, a bench, a car (crime/fire.js, the same
        // fire as arson's; in dry country it may grow into a wildfire from there: wildfire.js fromSmall)
        const small = this.fire.small;
        if (small && d < 400 && small.nodes.length < 60 && Math.random() < (g.wet > 0.5 ? 0.25 : 0.6)) {
            try { if (small.lightNear(x, z, 3, 'lightning')) this.strikeFires = (this.strikeFires || 0) + 1; } catch (e) { /* the crime system's business */ }
        }
        if (zone === 0) {
            // open country: a fire, if it is dry enough and it is not pouring there
            if (this.freq !== 'off' && g.dry > 0.55 && g.wet < 0.3 && Math.random() < 0.5 && this.fire.fuelAt(x, z) > 0.3) {
                if (!this.find('wildfire')) this.trigger('wildfire', { x, z, warn: 6, natural: true, cause: 'lightning' });
                else this.fire.ignite(x, z);
            }
        } else if (Math.random() < 0.35) {
            this.outage(x, z, 170 + Math.random() * 120, 60 + Math.random() * 90);
            if (d < 400) this.wx.forecast.say('Lightning has taken out the power near you.', 6);
        }
        if (game.destruction && zone !== 0 && Math.random() < 0.3) { game.destruction.ignite(x, game.world.groundAt(x, z) + 12, z); }
    }

    // ------------------------------------------------------------ power cuts
    outage(x, z, r, secs) {
        this.outages.push({ x, z, r, t: secs, k: 0 });
        this.outageCount++;
        if (this.outages.length > 4) this.outages.shift();
    }
    // The districts (their middles and a radius that reaches about half way to the next), once.
    districtTable() {
        if (this.dtab) return this.dtab;
        const list = [];
        for (const d of DISTRICTS) if (d && Array.isArray(d.seed) && !d.swamp) list.push({ id: d.id, name: d.name, x: d.seed[0], z: d.seed[1], r: 0 });
        for (const a of list) {
            let nd = 1e9;
            for (const b of list) if (b !== a) nd = Math.min(nd, Math.hypot(a.x - b.x, a.z - b.z));
            a.r = clamp(nd * 0.62, 220, 950);
        }
        this.dtab = list;
        return list;
    }
    districtsNear(x, z, R) { return this.districtTable().filter((d) => Math.hypot(d.x - x, d.z - z) < R + d.r * 0.5).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); }
    // A district's power off (on = true) or back on. Its street lamps, signs and windows go dark
    // (cover.js and the lamps' shaders read the areas), the buildings on generators stay lit.
    districtOutage(id, on) {
        const d = this.districtTable().find((q) => q.id === id);
        if (!d) return;
        let c = this.cuts.get(id);
        if (on) { if (!c) { this.cuts.set(id, c = { id, name: d.name, x: d.x, z: d.z, r: d.r, k: 0, on: true }); this.outageCount++; } c.on = true; } else if (c) c.on = false;
    }
    powerOutAt(x, z) {
        for (const c of this.cuts.values()) if (c.on && Math.hypot(x - c.x, z - c.z) < c.r) return c;
        return null;
    }
    stepOutages(h) {
        const cover = this.game.world.weather.cover, cam = this.game.camera.position;
        let dark = 0;
        for (let i = this.outages.length - 1; i >= 0; i--) {
            const o = this.outages[i];
            o.t -= h;
            o.k = Math.min(1, o.k + h * 2, Math.max(0, o.t));
            if (o.t <= 0) this.outages.splice(i, 1);
        }
        for (const [id, c] of this.cuts) { c.k = clamp(c.k + (c.on ? h * 1.5 : -h * 0.8), 0, 1); if (!c.on && c.k <= 0) this.cuts.delete(id); }
        // the slots the shaders have (cover.js SLOTS): the areas nearest the camera
        const all = this.outages.length + this.cuts.size;
        const slots = cover.outages.length;
        let pick = this._pick || (this._pick = []);
        pick.length = 0;
        for (const o of this.outages) pick.push(o);
        for (const c of this.cuts.values()) pick.push(c);
        if (all > slots) pick.sort((a, b) => (Math.hypot(a.x - cam.x, a.z - cam.z) - a.r) - (Math.hypot(b.x - cam.x, b.z - cam.z) - b.r));
        for (let i = 0; i < slots; i++) {
            const o = pick[i];
            if (o && o.k > 0) { cover.setOutage(i, o.x, o.z, o.r, o.k); if (Math.hypot(cam.x - o.x, cam.z - o.z) < o.r) dark = Math.max(dark, o.k); } else cover.setOutage(i, 0, 0, 1, 0);
        }
        this.game.world.weather.powerCut = dark;      // the camera is in an area without power (weather.js, the sound)
    }

    // A parked car that is woken needs its model's full body, and growing one is long work.
    // So while a disaster is on (from its warning) the full bodies of the models parked
    // round it are asked for (vehicles/carprebuild.js grows them in a worker, or a little
    // at a time where there is none), and only cars whose body is there are woken: no
    // frame grows a body.
    warm(dt, game) {
        this.warmT -= dt;
        if (!this.active.length || this.warmT > 0) return;
        this.warmT = 0.35;
        const P = game.playerPos();
        for (const d of this.active) {
            // where it is, or is about to be
            const ahead = d.dir !== undefined ? 45 : 0;
            const x = d.x !== undefined && d.kind !== 'wildfire' ? d.x + Math.sin(d.dir || 0) * ahead : P.x, z = d.z !== undefined && d.kind !== 'wildfire' ? d.z + Math.cos(d.dir || 0) * ahead : P.z;
            const list = game.world.colliders.query(x, z, 70);
            let asked = 0;
            for (let i = 0; i < list.length && asked < 4; i++) {
                const c = list[i];
                if (!c.parked || c.parked.taken || isBuilt(c.parked.kind, 0)) continue;
                prebuild.want(c.parked.kind, 0, { whole: true });
                asked++;
            }
        }
    }
    ready(kind) { return this.rate > 4 || isBuilt(kind, 0); }

    // ------------------------------------------------------------ harm, shared
    // Physics vehicles within r of a point.
    vehiclesNear(x, z, r, fn) {
        const r2 = r * r;
        for (const v of this.game.vehicles) {
            if (!v.pos) continue;
            const dx = v.pos.x - x, dz = v.pos.z - z;
            if (dx * dx + dz * dz < r2) fn(v, dx, dz);
        }
    }
    // How many more cars may be woken now (every one is a full physics car from then on:
    // no more than the machine affords).
    room() {
        const game = this.game;
        let awake = 0;
        for (const v of game.vehicles) if (v.npc && !v.emergency) awake++;
        return Math.min((WAKE_CAP[game.quality.name] || 8) - awake, this.wakeLeft);
    }
    // Parked cars and traffic within r become physics cars (at most `max` in one call).
    wake(x, z, r, max, d) {
        const game = this.game, out = [];
        const room = this.room();
        if (room <= 0 || this.wakeLeft <= 0) return out;
        max = Math.min(max, room, this.wakeLeft);
        // (far from the camera nothing is woken: a dent there would not be seen, and the car would cost as much as a near one)
        const cam = game.camera.position;
        if (this.rate <= 4 && Math.hypot(x - cam.x, z - cam.z) > WAKE_RANGE + r) return out;
        const list = game.world.colliders.query(x, z, r);
        for (let i = 0; i < list.length && out.length < max; i++) {
            const c = list[i];
            if (!c.parked || c.parked.taken || c.alive === false) continue;
            if (Math.hypot(c.x - x, c.z - z) > r) continue;
            if (!this.ready(c.parked.kind)) { prebuild.want(c.parked.kind, 0, { whole: true, urgent: true }); continue; }      // (its body is not grown yet: see warm())
            const car = game.parked.takeOver(c.parked, game);
            car.npcBrake = true; car.controls.handbrake = 1; car.wasParked = true;
            out.push(car); this.wakeLeft--;
        }
        if (game.traffic) {
            const ag = game.traffic.agents;
            for (let i = ag.length - 1; i >= 0 && out.length < max; i--) {
                const a = ag[i];
                if ((a.x - x) ** 2 + (a.z - z) ** 2 > r * r) continue;
                if (!this.ready(a.kind)) { prebuild.want(a.kind, 0, { whole: true, urgent: true }); continue; }
                const car = game.traffic.toPhysics(a, game);
                car.npcBrake = true;
                out.push(car); this.wakeLeft--;
            }
        }
        void d;
        return out;
    }
    // A blow to a car at its own position from direction (dx, dz): dents, parts, damage.
    // One a frame (denting a body is work): false when this frame has had its blow, and
    // the caller tries again. more: a second blow to the same car in the same frame.
    hitCar(v, impact, dx, dz, d, high = 0.5, more = false) {
        if (!v.crash) return false;
        // (too far off for a dent to be seen: the damage is counted and the body left alone)
        if (v.pos.distanceToSquared(this.game.camera.position) > 110 * 110 && this.rate <= 4) { v.damage = Math.min(1.5, (v.damage || 0) + impact * 0.02); if (d && !more) d.harm.cars++; return true; }
        if (!more) { if (this.hitLeft <= 0) return false; this.hitLeft--; }
        const l = Math.hypot(dx, dz) || 1;
        const S = v.spec || { W: 1.8, H: 1.4 };
        v.crash(v.pos.x - dx / l * (S.W || 1.8) * 0.5, v.pos.y - (v.cg || 0.5) + (S.H || 1.4) * high, v.pos.z - dz / l * (S.W || 1.8) * 0.5, dx / l, dz / l, impact);
        if (d) d.harm.cars++;
        return true;
    }
    // Street furniture within r knocked loose, flying off with the velocity velFn gives.
    breakProps(x, z, r, maxMass, max, velFn, d) {
        const game = this.game, list = game.world.colliders.query(x, z, r);
        let n = 0;
        max = Math.min(max, this.propLeft);
        for (let i = 0; i < list.length && n < max; i++) {
            const c = list[i];
            if (!c.breakable || !c.prop || c.prop.broken || !c.phys || c.phys.mass > maxMass || c.alive === false) continue;
            const dx = c.x - x, dz = c.z - z;
            if (dx * dx + dz * dz > r * r) continue;
            velFn(dx, dz, _v);
            game.onProp(c, _v.length(), { vel: _v });
            n++; this.propLeft--;
            if (d) d.harm.props++;
        }
        return n;
    }
    // People within r: knocked off their feet (flung with vx, vz) or sent running.
    people(x, z, r, knock, vx, vz, d) {
        const peds = this.game.peds;
        if (!peds) return;
        if (!knock) { peds.scare({ x, z }, r); return; }
        peds.forNear(x, z, r, (p) => {
            p.mode = 'down'; p.timer = 3 + Math.random() * 3; p.vx = vx + (Math.random() - 0.5) * 3; p.vz = vz + (Math.random() - 0.5) * 3; p.wave = 0; p.cross = null;
            if (d) d.harm.people++;
        });
    }
    hurtPlayer(n, d) {
        const g = this.game;
        if (!g.weapons || g.weapons.down) return;
        if (d) d.harm.player += n;
        if (this.testNoHurt) return;        // (the tests count the harm without letting it end the game)
        g.weapons.damagePlayer(g.mode === 'drive' ? n * 0.4 : n);
    }
    damageBuildings(x, y, z, radius, energy, kind, d) {
        const D = this.game.destruction;
        if (!D || !D.damageAt) return false;
        // (game/destruction.js takes kJ, and for quake, wind and flood what each wall section
        // has to take: a brick section falls at about 300, concrete 520, a shop front 45. The
        // figures here are ten thousand times that scale: a quake 500 x strength, a tornado's
        // core 300 x k, a hurricane 120 x k, a flood 60 to 80)
        try { D.damageAt(x, y, z, radius, energy / 1e4, kind); } catch (e) { return false; }
        if (d) d.harm.buildings++;
        return true;
    }

    // ------------------------------------------------------------ trees
    // The trees, in buckets: world.content.trees only grows as the land comes into full
    // detail (world/stream.js), so what is new since the last call is taken in.
    treeIndex() {
        const src = this.game.world.content.trees || [];
        if (!this.trees || src !== this.treeSrc) { this.trees = this.trees || new Map(); this.treeSrc = src; this.treeN = 0; }
        for (let i = this.treeN; i < src.length; i++) {
            const t = src[i];
            if (t._wx) continue;
            const e = t._wx = { t, down: false, burnt: false };
            const key = Math.floor(t.x / TREE_BUCKET) * 8192 + Math.floor(t.z / TREE_BUCKET);
            let b = this.trees.get(key);
            if (!b) this.trees.set(key, b = []);
            b.push(e);
        }
        this.treeN = src.length;
        return this.trees;
    }
    // The fields a tree is drawn in (world/city.js: trunk, crown, far ring) and which of them are crowns.
    treeFieldsOf(t) {
        const city = this.game.world.city, tf = (city.treeFields && city.treeFields[t.type]) || [];
        if (!this.crownSet) this.crownSet = new Set((city.crownFields || []).map((c) => c.field));
        return { all: tf.ring ? [...tf, tf.ring] : tf, crowns: tf.filter((f) => this.crownSet.has(f)) };
    }
    treesNear(x, z, r, fn) {
        const b = this.treeIndex();
        const i0 = Math.floor((x - r) / TREE_BUCKET), i1 = Math.floor((x + r) / TREE_BUCKET), j0 = Math.floor((z - r) / TREE_BUCKET), j1 = Math.floor((z + r) / TREE_BUCKET);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const list = b.get(i * 8192 + j);
            if (!list) continue;
            for (const e of list) if ((e.t.x - x) ** 2 + (e.t.z - z) ** 2 < r * r) fn(e);
        }
    }
    // Take a tree down (whole) or burn its crown off; it grows back after `secs`.
    fell(e, secs, burnOnly = false, d = null) {
        if (e.down || (burnOnly && e.burnt) || e.t.burnt || e.t._hid) return false;
        const F = this.treeFieldsOf(e.t);
        // (a tree drawn in one piece, a pine, has no crown to lose: it burns down)
        const whole = !burnOnly || !F.crowns.length || !F.crowns[0].drop;
        if (whole) for (const f of F.all) f.hide(e.t); else for (const f of F.crowns) f.drop(e.t);
        if (burnOnly) e.burnt = true; else e.down = true;
        e.whole = whole;
        this.felled.push({ e, t: secs });
        if (d) d.harm.trees++;
        return true;
    }
    restoreTrees(h) {
        for (let i = this.felled.length - 1; i >= 0; i--) {
            const f = this.felled[i];
            f.t -= h;
            if (f.t > 0) continue;
            const F = this.treeFieldsOf(f.e.t);
            if (f.e.whole) for (const fl of F.all) fl.show(f.e.t); else for (const fl of F.crowns) fl.undrop(f.e.t);
            f.e.down = false; f.e.burnt = false;
            this.felled.splice(i, 1);
        }
    }

    blips(out) {
        for (const d of this.active) if (d.blip) d.blip(out);
        this.response.blips(out);
    }
}

// --------------------------------------------------------------------- the response
// Closed roads and emergency vehicles round a place: barriers where the streets cross
// the edge of the area, a patrol car, an ambulance and a fire engine parked at three of
// them with their lights going. Traffic inside comes to a stop.
class Response {
    constructor(game, mgr) {
        this.game = game; this.mgr = mgr;
        this.sites = [];
        // one barrier: two feet, two posts, a red and white plank
        const parts = [];
        const add = (w, h, d, x, y, z, col) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); const c = new THREE.Color(col); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g); };
        for (let i = 0; i < 6; i++) add(0.5, 0.22, 0.06, -1.25 + i * 0.5, 0.95, 0, i % 2 ? 0xf2f2f2 : 0xd01818);
        add(0.5 * 6, 0.12, 0.05, 0, 0.6, 0, 0xf2f2f2);
        for (const s of [-1.2, 1.2]) { add(0.07, 1.05, 0.07, s, 0.55, 0, 0x8a8f96); add(0.1, 0.08, 0.7, s, 0.04, 0, 0x8a8f96); }
        const geo = mergeGeos(parts);
        this.cap = 40;
        this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 }), this.cap);
        this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = true;
        game.scene.add(this.mesh);
        // a lamp on each barrier that blinks at night
        this.slots = [];
        // the services' full bodies are grown in the background from the start (carprebuild.js),
        // so that none is grown in the frame in which it drives up
        for (const role of Object.keys(SERVICE)) for (const k of serviceKinds(role)) prebuild.want(k, 0, { whole: true });
    }

    // Close the roads into a circle. Returns the site (pass it to close()).
    open(x, z, r, secs, opts = {}) {
        const game = this.game, plan = game.world.plan, cols = game.world.colliders;
        const site = { x, z, r, t: secs, barriers: [], cars: [], coming: [], stopT: 0, done: false };
        const cross = [];
        for (const e of plan.edges) {
            const A = plan.nodes[e.a], B = plan.nodes[e.b];
            const da = Math.hypot(A.x - x, A.z - z), db = Math.hypot(B.x - x, B.z - z);
            if ((da < r) === (db < r)) continue;
            // where the edge crosses the circle
            const dx = B.x - A.x, dz = B.z - A.z, fx = A.x - x, fz = A.z - z;
            const a = dx * dx + dz * dz, b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - r * r;
            const disc = b * b - 4 * a * c;
            if (disc < 0) continue;
            const sq = Math.sqrt(disc);
            let t = (-b - sq) / (2 * a);
            if (t < 0 || t > 1) t = (-b + sq) / (2 * a);
            if (t < 0.02 || t > 0.98) continue;
            cross.push({ e, t, x: A.x + dx * t, z: A.z + dz * t, yaw: Math.atan2(dx, dz), out: da < r ? 1 : -1, w: ROAD_BY_ID[e.cls].width, d: Math.hypot(A.x + dx * t - game.camera.position.x, A.z + dz * t - game.camera.position.z) });
        }
        // nearest to the player first; a limited number of them
        cross.sort((p, q) => p.d - q.d);
        const used = this.slots.length;
        for (const c of cross) {
            if (site.barriers.length >= (opts.max || 8) || used + site.barriers.length * 3 >= this.cap) break;
            const y = plan.edgeHeight(c.e, c.t);
            const n = Math.max(1, Math.min(4, Math.round(c.w / 3.4)));
            const b = { ...c, y, boxes: [], col: null };
            for (let i = 0; i < n; i++) {
                const off = (i - (n - 1) / 2) * 3.2;
                b.boxes.push({ x: c.x + Math.cos(c.yaw) * off, y, z: c.z - Math.sin(c.yaw) * off, yaw: c.yaw });
            }
            b.col = cols.addOBB(c.x, c.z, c.w / 2, 0.25, -c.yaw, y, y + 1.1, { solid: true, barrier: true });
            site.barriers.push(b);
        }
        // the services: by the barriers nearest the player, just outside the closed area
        const kinds = opts.vehicles || ['police', 'ambulance', 'firetruck'];
        site.barriers.slice(0, kinds.length).forEach((b, i) => {
            const fx = Math.sin(b.yaw) * b.out, fz = Math.cos(b.yaw) * b.out;
            // (they drive up one after another: a car is a good deal to build, one a frame at most)
            const ks = serviceKinds(kinds[i]);
            const kind = ks.length ? ks[Math.floor(Math.random() * ks.length)] : kinds[i];
            prebuild.want(kind, 0, { whole: true, urgent: true });
            site.coming.push({ kind, role: kinds[i], bx: b.x + Math.cos(b.yaw) * 1.5, bz: b.z - Math.sin(b.yaw) * 1.5, fx, fz, yaw: b.yaw + Math.PI / 2 + 0.3, tries: 0 });
        });
        this.sites.push(site);
        this.rebuild();
        return site;
    }
    close(site) {
        if (!site || site.done) return;
        site.done = true;
        for (const b of site.barriers) if (b.col) b.col.alive = false;
        for (const c of site.cars) { c.siren = false; c.lightsOn = false; c.emergency = false; c.wokeAt = -999; }
        this.sites.splice(this.sites.indexOf(site), 1);
        this.rebuild();
    }
    rebuild() {
        let n = 0;
        for (const s of this.sites) for (const b of s.barriers) for (const q of b.boxes) {
            if (n >= this.cap) break;
            _m.compose(_v.set(q.x, q.y, q.z), _q.setFromAxisAngle(_y, q.yaw), _s);
            this.mesh.setMatrixAt(n++, _m);
        }
        this.mesh.count = n;
        this.mesh.instanceMatrix.needsUpdate = true;
    }
    step(h, game) {
        for (let i = this.sites.length - 1; i >= 0; i--) {
            const s = this.sites[i];
            s.t -= h;
            if (s.t <= 0) { this.close(s); continue; }
            // the cars stay while the site is open and the player is in the district
            for (let k = s.cars.length - 1; k >= 0; k--) {
                const c = s.cars[k];
                if (game.vehicles.indexOf(c) < 0) { s.cars.splice(k, 1); continue; }
                if (c.driver !== 'player') c.wokeAt = game.realTime;
            }
            // traffic inside the closed area stops; people are sent away from it
            s.stopT -= h;
            if (s.stopT <= 0) {
                s.stopT = 1.5;
                if (game.traffic) for (const a of game.traffic.agents) { if ((a.x - s.x) ** 2 + (a.z - s.z) ** 2 < (s.r + 6) ** 2) { if (a.vmaxWas === undefined) a.vmaxWas = a.vmax; a.vmax = 0.01; } else if (a.vmaxWas !== undefined) { a.vmax = a.vmaxWas; a.vmaxWas = undefined; } }
                if (game.peds) game.peds.scare({ x: s.x, z: s.z }, Math.min(s.r, 60));
            }
        }
    }
    frame(dt, game, st) {
        for (const s of this.sites) {
            const c = s.coming.shift();
            if (!c) continue;
            // (its body not grown yet: it comes a little later)
            if (!this.mgr.ready(c.kind)) { prebuild.want(c.kind, 0, { whole: true, urgent: true }); s.coming.push(c); break; }
            // a clear place on the road outside the barrier: nobody is to be parked on
            const P = game.playerPos();
            const free = (x, z) => {
                if (Math.hypot(P.x - x, P.z - z) < 15) return false;
                for (const v of game.vehicles) if (v.pos && Math.hypot(v.pos.x - x, v.pos.z - z) < 11) return false;
                if (game.traffic) for (const a of game.traffic.agents) if ((a.x - x) ** 2 + (a.z - z) ** 2 < 100) return false;
                return true;
            };
            let found = false;
            for (const d of [9, 18, 28]) { c.x = c.bx + c.fx * d; c.z = c.bz + c.fz * d; if (free(c.x, c.z)) { found = true; break; } }
            if (!found) { if (++c.tries < 40) s.coming.push(c); break; }
            if (game.parked) game.parked.clearAround(c.x, c.z, 6);
            let car = null;
            const liv = liveryOf(c.kind);
            try { car = game.spawnCar(c.kind, c.x, c.z, c.yaw, { paint: liv ?? (c.role === 'police' ? 0x1a1a1e : 0xf2f2ee), finish: 'gloss', tint: 0.3 }); } catch (e) { car = null; }
            if (car) {
                car.npc = true; car.npcBrake = true; car.controls.handbrake = 1; car.controls.brake = 1;
                car.siren = true; car.lightsOn = true; car.emergency = true; car.wokeAt = game.realTime;
                s.cars.push(car);
            }
            break;
        }
        // the nearest siren at a scene
        let best = null, bd = 1e9;
        const cam = game.camera.position;
        for (const s of this.sites) for (const c of s.cars) {
            if (!c.siren) continue;
            const d = c.pos.distanceTo(cam);
            if (d < bd) { bd = d; best = c; }
        }
        if (best) st.siren = { d: bd, pan: game.wx.panOf(best.pos.x, best.pos.z), x: best.pos.x, y: best.pos.y + 1.4, z: best.pos.z };
    }
    blips(out) {
        for (const s of this.sites) for (const c of s.cars) out.push({ x: c.pos.x, z: c.pos.z, color: '#ff4a3a', size: 3.5 });
    }
}

// Join geometries that have position, normal and color (BoxGeometry parts).
function mergeGeos(parts) {
    let n = 0, ni = 0;
    for (const g of parts) { n += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = new Uint16Array(ni);
    let o = 0, oi = 0;
    for (const g of parts) {
        pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3);
        const ix = g.index.array;
        for (let i = 0; i < ix.length; i++) idx[oi + i] = ix[i] + o;
        o += g.attributes.position.count; oi += ix.length;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
}

export function installDisasters(game) {
    game.disasters = new Disasters(game);
    return game.disasters;
}
