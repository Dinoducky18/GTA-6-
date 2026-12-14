import { CITYMAP, CITY_DEF } from '../../data/cities/index.js';
// (round 21) the weather table of the city being played (null in Miami: the calendar it always had)
const CITY_WX = CITYMAP ? (CITY_DEF.weather || {}) : null;
// (the air's dampness: from the climate, or the table's own `rain` 0 (a desert) .. 1 (wet))
// (round 30) a foggy coast's own share of fog banks, `weather.fogs` in the city's module (San Francisco, Seattle): more
// of them, from evening to late morning and in a breeze too; a city without the field: as before
const CITY_FOGS = CITY_WX && CITY_WX.fogs > 0 ? CITY_WX.fogs : 0;
const CITY_HUM = CITY_WX ? (CITY_WX.rain !== undefined ? 0.16 + 0.44 * Math.max(0, Math.min(1, CITY_WX.rain)) : ({ desert: 0.2, dry: 0.32, temperate: 0.5, humid: 0.56, tropical: 0.45 }[CITY_WX.climate] ?? 0.5)) : 0.45;
// The weather as a simulated state, not a random pick. No drawing in here (and no
// three.js), so it runs in node for the tests and can be copied to look ahead.
//
// Three layers:
//   1. The air over the whole map (the "synoptic" state): pressure, the humidity and
//      temperature of the air mass, the prevailing wind. Smooth functions of time.
//   2. Systems that travel with that wind across the map: showers, thunderstorm cells
//      (some with a hail core), fronts (a band of rain with colder air and a wind shift
//      behind it), fog banks, dust clouds. They are born at the upwind edge, at a rate
//      that follows the pressure and the humidity, cross the map and die. Where you
//      stand decides what you get: you can drive out of a shower.
//   3. The ground, on a coarse grid: how wet it is, puddles, snow depth, ice, how dry the
//      country has become, how much rain fell lately. It remembers the weather that
//      passed over each place.
//
// Time is counted in game hours, distances in metres. Everything random comes from one
// small generator whose state can be copied: fork() gives a copy that is stepped ahead
// for the forecast, and what it says is what will happen (unless a disaster interferes).
//
// The map is not known in here: the caller hands in its bounds and three functions,
// height(x, z), dryLand(x, z) (0..1: how much of the place is dry country that can
// raise dust) and the water level.

const TAU = Math.PI * 2;
// game hours in which the whole ground grid is brought up to date once (round 15: 4.5 real
// seconds with the default 12-minute day; before, 1/24 of the grid ten times a second, about
// 7,000 weather samples a second on the full map; now about 3,300, a row or two a frame)
export const GROUND_PERIOD = 0.15;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const KIND_IDS = ['clear', 'hazy', 'partly', 'overcast', 'drizzle', 'rain', 'storm', 'fog', 'mist', 'windy', 'hail', 'snow', 'sleet', 'dust'];
export const KIND_LABEL = {
    clear: 'Clear', hazy: 'Hazy heat', partly: 'Partly cloudy', overcast: 'Overcast', drizzle: 'Drizzle', rain: 'Rain',
    storm: 'Thunderstorm', fog: 'Fog', mist: 'Mist', windy: 'Strong wind', hail: 'Hail', snow: 'Snow', sleet: 'Sleet', dust: 'Dust storm',
    hurricane: 'Hurricane', blizzard: 'Blizzard', tornado: 'Tornado', smoke: 'Smoke', hotwind: 'Hot dry wind',
};
// settings saved by earlier versions
export const KIND_ALIAS = { cloudy: 'overcast' };
export const SEASONS = ['auto', 'spring', 'summer', 'autumn', 'winter'];
const SEASON_DAY = { spring: 105, summer: 200, autumn: 290, winter: 20 };

// What a fixed kind of weather (the setting, or a disaster that takes the sky over)
// pulls the local state towards. tmin / tmax / tset bound the temperature.
export const FIXED = {
    clear: { cloud: 0.12, precip: 0, fog: 0, wind: 3, thunder: 0, hail: 0, dust: 0, haze: 0 },
    hazy: { cloud: 0.14, precip: 0, fog: 0, wind: 1.5, thunder: 0, hail: 0, dust: 0, haze: 1, tmin: 31 },
    partly: { cloud: 0.46, precip: 0, fog: 0, wind: 4, thunder: 0, hail: 0, dust: 0, haze: 0 },
    overcast: { cloud: 0.92, precip: 0, fog: 0.03, wind: 5, thunder: 0, hail: 0, dust: 0, haze: 0 },
    drizzle: { cloud: 0.92, precip: 0.17, fog: 0.1, wind: 4, thunder: 0, hail: 0, dust: 0, haze: 0, tmin: 5 },
    rain: { cloud: 0.97, precip: 0.7, fog: 0.08, wind: 7, thunder: 0, hail: 0, dust: 0, haze: 0, tmin: 5 },
    storm: { cloud: 1, precip: 1, fog: 0.1, wind: 13, thunder: 1, hail: 0, dust: 0, haze: 0, tmin: 8 },
    fog: { cloud: 0.6, precip: 0, fog: 0.8, wind: 1, thunder: 0, hail: 0, dust: 0, haze: 0 },
    mist: { cloud: 0.5, precip: 0, fog: 0.36, wind: 1.5, thunder: 0, hail: 0, dust: 0, haze: 0 },
    windy: { cloud: 0.4, precip: 0, fog: 0, wind: 17, thunder: 0, hail: 0, dust: 0, haze: 0 },
    hail: { cloud: 1, precip: 0.85, fog: 0.05, wind: 10, thunder: 0.7, hail: 1, dust: 0, haze: 0, tmin: 9 },
    snow: { cloud: 0.95, precip: 0.6, fog: 0.12, wind: 4, thunder: 0, hail: 0, dust: 0, haze: 0, tmax: -2 },
    sleet: { cloud: 0.95, precip: 0.5, fog: 0.08, wind: 6, thunder: 0, hail: 0, dust: 0, haze: 0, tset: 1.6 },
    dust: { cloud: 0.3, precip: 0, fog: 0, wind: 16, thunder: 0, hail: 0, dust: 1, haze: 0.3, tmin: 26 },
    hurricane: { cloud: 1, precip: 1, fog: 0.15, wind: 40, thunder: 0.45, hail: 0, dust: 0, haze: 0, tmin: 14, tmax: 25 },
    // (round 22: the hot dry wind of a city's table, game/disasters/events.js; held by that event only, not a setting)
    hotwind: { cloud: 0.06, precip: 0, fog: 0, wind: 18, thunder: 0, hail: 0, dust: 0.1, haze: 0.5, tmin: 31 },
    blizzard: { cloud: 1, precip: 1, fog: 0.6, wind: 23, thunder: 0, hail: 0, dust: 0, haze: 0, tmax: -6 },
};

// ----------------------------------------------------------------------- noise
// (round 20: every entry the same shape of object, with the three optional temperatures there (undefined where not set))
for (const k of Object.keys(FIXED)) { const f = FIXED[k]; FIXED[k] = { cloud: f.cloud, precip: f.precip, fog: f.fog, wind: f.wind, thunder: f.thunder, hail: f.hail, dust: f.dust, haze: f.haze, tmin: f.tmin, tmax: f.tmax, tset: f.tset }; }

function hashI(i, seed) {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul(seed | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}
// smooth value noise of one variable, -1..1
function n1(t, seed) {
    const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
    return lerp(hashI(i, seed), hashI(i + 1, seed), u) * 2 - 1;
}
// smooth value noise of two variables, -1..1
// (round 20, drive) The same two noises with their arguments and their result in NS, a typed array, for sample():
// NS[0], NS[1] in, NS[2] out. A number handed to or back from a call that is not compiled into its caller is a new
// object each time; an array's slot is not.
const NS = new Float64Array(3);
// (round 23: hashI() written out in them, the same numbers: its answer, a fraction handed back from a call the engine did not
// compile in, was a new object, four to a noise, a dozen noises a place sampled)
function n2s(seed) {
    const x = NS[0], y = NS[1];
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const sk = Math.imul(seed | 0, 668265263), i0 = (xi + yi * 7919) | 0, i1 = (xi + 1 + yi * 7919) | 0, i2 = (xi + (yi + 1) * 7919) | 0, i3 = (xi + 1 + (yi + 1) * 7919) | 0;
    let h = Math.imul(i0, 374761393) ^ sk; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; const a = (h >>> 0) / 4294967296;
    h = Math.imul(i1, 374761393) ^ sk; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; const b = (h >>> 0) / 4294967296;
    h = Math.imul(i2, 374761393) ^ sk; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; const c = (h >>> 0) / 4294967296;
    h = Math.imul(i3, 374761393) ^ sk; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; const d = (h >>> 0) / 4294967296;
    NS[2] = ((a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v) * 2 - 1;
}
function n1s(seed) {
    const t = NS[0], i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f), sk = Math.imul(seed | 0, 668265263);
    let h = Math.imul(i | 0, 374761393) ^ sk; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; const a = (h >>> 0) / 4294967296;
    h = Math.imul((i + 1) | 0, 374761393) ^ sk; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; const b = (h >>> 0) / 4294967296;
    NS[2] = (a + (b - a) * u) * 2 - 1;
}
function n2(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hashI(xi + yi * 7919, seed), b = hashI(xi + 1 + yi * 7919, seed);
    const c = hashI(xi + (yi + 1) * 7919, seed), d = hashI(xi + 1 + (yi + 1) * 7919, seed);
    return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
// The compass point a wind comes FROM, for a wind that blows towards (wx, wz); north is -z.
export function compassOf(wx, wz) {
    const a = Math.atan2(-wx, wz);            // bearing of the source: 0 = north
    return COMPASS[((Math.round(a / (TAU / 8)) % 8) + 8) % 8];
}

export function makeSample() {
    return {
        temp: 15, humidity: 0.5, pressure: 1013, wind: 3, wx: 1, wz: 0, gust: 0, cloud: 0.2, precip: 0, rain: 0, snow: 0, hail: 0,
        thunder: 0, fog: 0, dust: 0, haze: 0, visibility: 20000, kind: 'clear', ptype: '',
    };
}

// (round 23) a weather system, one shape for every kind: made by add() and by fork()'s copies alike (a copy made with {...s}
// was an object of another shape, and sample() then read every number of every system as a new number object)
function sysOf(given, id, born) {
    const sys = {
            kind: given.kind, id, born, life: +given.life || 1,
            x: +given.x || 0, z: +given.z || 0, vx: +given.vx || 0, vz: +given.vz || 0, v: +given.v || 0,
            r: +given.r || 0, w: +given.w || 0, nx: +given.nx || 0, nz: +given.nz || 0,
            peak: +given.peak || 0, dT: +given.dT || 0, shift: +given.shift || 0,
            storms: !!given.storms, hail: given.hail ? 1 : 0, local: given.local ? 1 : 0,
        };
    for (const k in given) if (!(k in sys)) sys[k] = given[k];
    return sys;
}

// (round 23) The ground grid's own sample: the same fields as makeSample()'s, but an object of its own kind, which no other code
// gets hold of. The samples handed out to the rest of the game share one kind of object; a field of it given anything but a
// number anywhere makes every fraction later written to that field, in every sample, a new number object: the ground grid
// writes eighteen of them for each of its hundred places a frame.
class GridSample {
    constructor() {
        this.temp = 15.5; this.humidity = 0.5; this.pressure = 1013.5; this.wind = 3.5; this.wx = 0.5; this.wz = 0.5; this.gust = 0.5; this.cloud = 0.2; this.precip = 0.5; this.rain = 0.5; this.snow = 0.5; this.hail = 0.5;
        this.thunder = 0.5; this.fog = 0.5; this.dust = 0.5; this.haze = 0.5; this.visibility = 20000.5; this.kind = 'clear'; this.ptype = '';
    }
}

export class WeatherSim {
    // opts: { bounds: { x0, z0, x1, z1 }, seed, env: { height, dryLand }, season, ground: false to leave the ground grid out }
    constructor(opts = {}) {
        const b = opts.bounds || { x0: -2000, z0: -2000, x1: 2000, z1: 2000 };
        this.bounds = b;
        this.cx = (b.x0 + b.x1) / 2; this.cz = (b.z0 + b.z1) / 2;
        this.half = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2;
        this.area = (b.x1 - b.x0) * (b.z1 - b.z0) / 1e6;        // km2
        this.seed = (opts.seed ?? 7) | 0;
        this.env = opts.env || {};
        this.height = this.env.height || (() => 5);
        this.dryLand = this.env.dryLand || (() => 0.3);
        this.season = opts.season || 'auto';
        this.doy0 = opts.doy0 ?? 135;            // the day of the year the calendar starts on (round 22: a city starts on today's date)
        this.snowFloor = 0;                      // cm of snow that lie by the season alone (round 22, world/season.js); 0: none
        this.t = opts.t0 ?? 9.3;                 // game hours since the sim began
        this.hour = 14;                          // hour of the day, given by the game
        this.rs = (this.seed * 2654435761 + 12345) >>> 0 || 1;
        this.systems = [];
        this.nextId = 1;
        this.fix = null;                         // a kind of weather held everywhere (FIXED)
        this.fixW = 0;                           // how much of it has taken over, 0..1
        this.fixTarget = 0;
        this.driftX = 0; this.driftZ = 0;
        this.syn = { P: 1013, dP: 0, H: 0.5, Ta: 0, dir: 0.6, wx: 1, wz: 0, speed: 4, unsettled: 0.2, tmean: 15, doy: 135 };
        this.onStrike = null;                    // (x, z) lightning
        this.focus = { x: this.cx, z: this.cz }; // where forced thunder strikes (the player)
        this.strikeAcc = 0;
        this.realPerHour = 30;                   // real seconds in a game hour (the game sets it from the length of its day)
        this._out = makeSample();
        this.updateSyn();
        // the ground
        if (opts.ground !== false) {
            const cell = clamp(Math.sqrt(this.area) * 13, 45, 150);     // 49 m on a 14 km2 map, 142 m on 120 km2: some 6,000 cells either way
            this.cell = cell;
            this.gw = Math.max(8, Math.ceil((b.x1 - b.x0) / cell)); this.gh = Math.max(8, Math.ceil((b.z1 - b.z0) / cell));
            const n = this.gw * this.gh;
            this.wet = new Float32Array(n); this.puddle = new Float32Array(n); this.snowD = new Float32Array(n);
            this.ice = new Float32Array(n); this.dry = new Float32Array(n).fill(0.3); this.rainAcc = new Float32Array(n);
            this.alt = new Float32Array(n); this.dryK = new Float32Array(n);
            // the county of each cell (0 city, 1 suburbs, 2 country, -1 sea) and how near the
            // water it is (1 on the shore and over the sea near it, 0 half a kilometre inland)
            this.cty = new Int8Array(n).fill(1); this.coast = new Float32Array(n);
            const county = this.env.county, inland = this.env.inland;
            for (let j = 0; j < this.gh; j++) for (let i = 0; i < this.gw; i++) {
                const x = b.x0 + (i + 0.5) * cell, z = b.z0 + (j + 0.5) * cell, k = j * this.gw + i;
                this.alt[k] = this.height(x, z);
                this.dryK[k] = this.dryLand(x, z);
                if (county) this.cty[k] = county(x, z);
                if (inland) { const d = inland(x, z); this.coast[k] = d < -900 ? 0 : sstep(550, 40, d); }
            }
            this.rowT = new Float64Array(this.gh).fill(this.t);
            this.row = 0;
            this.groundVersion = 0;
        }
        // a first few systems, so that the sky is not empty when the game starts
        this.prime();
    }

    rnd() {
        let s = this.rs;
        s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
        this.rs = s || 1;
        return s / 4294967296;
    }

    // ------------------------------------------------------------ the air mass
    dayOfYear() {
        if (this.season !== 'auto' && SEASON_DAY[this.season] !== undefined) return SEASON_DAY[this.season];
        return (this.doy0 + this.t / 24 * 6) % 365;      // the calendar moves six days in a game day
    }
    updateSyn() {
        const s = this.syn, t = this.t, sd = this.seed;
        s.doy = this.dayOfYear();
        // (the game's own calendar is Miami's: warm all year, drier skies; a season asked for by name keeps the old temperate one)
        const miami = this.season === 'auto';
        s.tmean = miami ? 25 + 4 * Math.cos(TAU * (s.doy - 200) / 365) : 15 + 10 * Math.cos(TAU * (s.doy - 200) / 365);
        // (round 21: another city's own year, data/cities/<id>.js `weather`: the year's mean and how far summer and winter are from it)
        if (CITY_WX) s.tmean = (CITY_WX.tmeanYear ?? 15) + (CITY_WX.tswing ?? 10) * Math.cos(TAU * (s.doy - 200) / 365);
        const P = 1013 + 11 * n1(t / 56 + 3.1, sd + 1) + 5 * n1(t / 17 + 9.7, sd + 2);
        s.dP = P - s.P; s.P = P;
        s.unsettled = clamp((1017 - P) / 15, 0, 1);
        s.H = clamp((CITY_WX ? CITY_HUM : miami ? 0.45 : 0.52) + 0.24 * n1(t / 38 + 1.3, sd + 3) + 0.2 * (s.unsettled - 0.35), 0.12, 0.98);
        s.Ta = 5 * n1(t / 84 + 5.5, sd + 4);
        s.dir = 0.7 + 2.4 * n1(t / 64 + 2.2, sd + 5) + 0.5 * n1(t / 15, sd + 6);
        s.wx = Math.sin(s.dir); s.wz = Math.cos(s.dir);
        // (gales come with low pressure, and now and then on a dry day too)
        const gale = Math.max(0, n1(t / 33 + 4.4, sd + 9) - 0.42) * 17;
        s.speed = clamp(4.2 + 3.2 * n1(t / 21 + 7.7, sd + 7) + 7 * Math.max(0, s.unsettled - 0.45) + gale + 1.2 * n1(t / 4.3, sd + 8), 0.4, 21);
    }

    // ------------------------------------------------------------ systems
    // Somewhere on the upwind side of the map, far enough out that the system arrives
    // rather than appears.
    upwind(r, spread = 1) {
        const s = this.syn, d = this.half + r + 150;
        const lat = (this.rnd() * 2 - 1) * this.half * spread;
        return { x: this.cx - s.wx * d - s.wz * lat, z: this.cz - s.wz * d + s.wx * lat };
    }
    // metres per game hour: systems move with the wind, a good deal slower than it blows
    travel() { return 260 + this.syn.speed * 42; }
    // (round 20, drive: every system is the same kind of object, with every field there from the start and in the same
    // order, whatever its kind. sample() reads a dozen of their numbers for every place it is asked about; with fronts,
    // showers, storms, fog and dust each a different shape of object, each of those reads made a new number object:
    // some 400 to 650 bytes a place, and the ground grid asks for 91 places a row.)
    add(given) {
        const sys = sysOf(given, this.nextId++, this.t);
        this.systems.push(sys);
        return sys;
    }
    spawn(kind, at = null) {
        const s = this.syn, v = this.travel() * (0.8 + 0.4 * this.rnd());
        const crossing = (r) => (2 * (this.half + r + 200)) / v;
        if (kind === 'front') {
            const w = 500 + 700 * this.rnd();
            const p = at || this.upwind(w * 0.4, 0);
            return this.add({ kind, x: p.x, z: p.z, nx: s.wx, nz: s.wz, v: v * 1.15, w, peak: 0.45 + 0.5 * this.rnd(), dT: -(2.5 + 5 * this.rnd()), shift: (this.rnd() < 0.5 ? -1 : 1) * (0.5 + 0.6 * this.rnd()), life: crossing(w * 3) * 1.4, storms: this.rnd() < 0.3 + 0.4 * s.unsettled ? 1 : 0 });
        }
        const sizes = { shower: [550, 1300], storm: [900, 1900], fog: [700, 1600], dust: [900, 2000] }[kind];
        const r = sizes[0] + (sizes[1] - sizes[0]) * this.rnd();
        let p = at || this.upwind(r);
        if (kind === 'fog' && !at) {
            // fog gathers where it is: in the lowest of a few places on the map
            const b = this.bounds;
            let best = 1e9;
            for (let i = 0; i < 4; i++) {
                const q = { x: b.x0 + this.rnd() * (b.x1 - b.x0), z: b.z0 + this.rnd() * (b.z1 - b.z0) }, h = this.height(q.x, q.z);
                if (h < best) { best = h; p = q; }
            }
        }
        const sys = { kind, x: p.x, z: p.z, r, vx: s.wx * v, vz: s.wz * v, peak: 0.35 + 0.65 * this.rnd(), life: crossing(r) * (0.8 + 0.5 * this.rnd()) };
        if (kind === 'storm') { sys.peak = 0.65 + 0.35 * this.rnd(); sys.hail = this.rnd() < 0.3 ? 1 : 0; }
        if (kind === 'fog') { sys.vx *= 0.25; sys.vz *= 0.25; sys.life = 3 + 5 * this.rnd(); sys.peak = 0.6 + 0.4 * this.rnd(); }
        if (kind === 'dust') sys.peak = 0.7 + 0.3 * this.rnd();
        return this.add(sys);
    }
    // how strong a system is at this point of its life: grows, holds, fades
    strength(sys) {
        const u = (this.t - sys.born) / sys.life;
        if (u <= 0 || u >= 1) return 0;
        return Math.min(1, u / 0.12, (1 - u) / 0.18);
    }
    prime() {
        // as if the sim had been running for a while: a few systems already on the map
        const n = Math.round(clamp(this.area / 9, 1, 14) * (0.4 + this.syn.unsettled));
        for (let i = 0; i < n; i++) {
            const sys = this.spawn(this.rnd() < 0.25 ? 'storm' : 'shower');
            const u = 0.15 + 0.5 * this.rnd();
            sys.born -= sys.life * u;
            sys.x += sys.vx * sys.life * u; sys.z += sys.vz * sys.life * u;
        }
    }
    stepSystems(dtH) {
        const s = this.syn, list = this.systems;
        for (let i = list.length - 1; i >= 0; i--) {
            const sys = list[i];
            if (sys.kind === 'front') { sys.x += sys.nx * sys.v * dtH; sys.z += sys.nz * sys.v * dtH; } else { sys.x += sys.vx * dtH; sys.z += sys.vz * dtH; }
            if (this.t - sys.born > sys.life) list.splice(i, 1);
        }
        // births: more of them the lower the pressure and the damper the air; more on a bigger map
        const k = clamp(this.area / 14, 0.7, 9), hour = this.hour;      // (as many systems to the square kilometre on a map of 120 km2 as on one of 14)
        const afternoon = Math.max(0, Math.cos((hour - 16) / 24 * TAU));
        const damp = sstep(0.3, 0.75, s.H);
        const cold = s.tmean + s.Ta < 4;
        const rate = {
            shower: (0.05 + 0.5 * s.unsettled) * damp * k,
            storm: cold ? 0.01 : (0.012 + 0.2 * s.unsettled * s.unsettled + 0.08 * afternoon * sstep(20, 30, s.tmean + s.Ta)) * damp * k,
            front: 0.012 + 0.05 * s.unsettled + (s.dP < 0 ? 0.03 : 0),
            fog: CITY_FOGS ? ((hour > 18.5 || hour < 11) && s.speed < 9 ? 0.22 * CITY_FOGS * sstep(0.4, 0.75, s.H) * k : 0)
                : (hour > 21.5 || hour < 7.5) && s.speed < 5 ? 0.22 * sstep(0.55, 0.8, s.H) * k : 0,
            dust: s.speed > 9 && s.H < 0.42 ? 0.18 * sstep(9, 15, s.speed) * k : 0,
        };
        let count = 0;
        for (const sys of list) if (sys.kind !== 'front') count++;
        for (const kind of ['shower', 'storm', 'front', 'fog', 'dust']) {
            if (count > 5 * k + 3) break;
            if (kind === 'front' && list.some((q) => q.kind === 'front')) continue;
            if (this.rnd() < rate[kind] * dtH) { this.spawn(kind); count++; }
        }
        // showers and storms that grow where they are on a warm, damp afternoon (they do not
        // come in from the edge: the sky clouds over, it rains, it thunders, it clears), more
        // over the county that favours them (COUNTY)
        if (this.cty && count <= 5 * k + 3) {
            const warmth = sstep(14, 28, s.tmean + s.Ta), heat = (0.25 + 0.75 * afternoon) * warmth * damp * k;
            for (const kind of ['shower', 'storm']) {
                const base = kind === 'shower' ? 0.06 + 0.1 * s.unsettled : cold ? 0 : 0.015 + 0.07 * s.unsettled;
                if (!(this.rnd() < base * heat * 2 * dtH)) continue;
                // a place: of three tried, the one whose county favours it most (by chance)
                const b = this.bounds;
                let best = null, bw = -1;
                for (let i = 0; i < 3; i++) {
                    const q = { x: b.x0 + this.rnd() * (b.x1 - b.x0), z: b.z0 + this.rnd() * (b.z1 - b.z0) };
                    const C = COUNTY[this.cty[this.cellAt(q.x, q.z)] + 1] || COUNTY[2], wgt = (kind === 'shower' ? C.shower : C.storm) * this.rnd();
                    if (wgt > bw) { bw = wgt; best = q; }
                }
                const sys = this.spawn(kind, best);
                sys.local = 1;
                // (it grows slowly where it stands: clouds first, then the rain)
                sys.life *= 0.7;
                count++;
            }
        }
        // lightning: counted in real seconds, not game hours (a game hour is half a minute
        // with the default 12-minute day: 70 strikes a game hour were two or three flashes
        // a second from every storm cell on the map). A strong cell strikes about once in
        // eight seconds, a weak one once in forty; a held storm once in seven.
        // (and never two within a couple of seconds, whichever cells they come from: several
        // storms on the map together were a flicker)
        if (this.onStrike) {
            const realS = dtH * this.realPerHour;
            this.sinceStrike = (this.sinceStrike ?? 99) + realS;
            for (const sys of list) {
                if (sys.kind !== 'storm' || this.sinceStrike < 2.2) continue;
                const st = this.strength(sys) * sys.peak;
                if (st > 0.3 && this.rnd() < st * realS / 8) {
                    this.sinceStrike = 0;
                    const a = this.rnd() * TAU, d = Math.sqrt(this.rnd()) * sys.r * 0.75;
                    this.onStrike(sys.x + Math.cos(a) * d, sys.z + Math.sin(a) * d);
                }
            }
            const f = this.fix && this.fixW > 0.5 ? FIXED[this.fix] : null;
            if (f && f.thunder > 0 && this.sinceStrike >= 2.2 && this.rnd() < f.thunder * realS / 7) {
                this.sinceStrike = 0;
                const a = this.rnd() * TAU, d = 250 + this.rnd() * 1500;
                this.onStrike(this.focus.x + Math.cos(a) * d, this.focus.z + Math.sin(a) * d);
            }
        }
    }

    // ------------------------------------------------------------ what it is like at a place
    sample(x, z, out = this._out, alt = undefined) {
        if (alt === undefined) alt = this.height(x, z);
        const A = this._arg || (this._arg = new Float64Array(3));
        A[0] = x; A[1] = z; A[2] = alt;
        return this.sampleArg(out);
    }
    // The same with the place and its height in this._arg (x, z, height): for the ground grid's rows, which ask 91 times
    // a row (round 20: three numbers handed over as arguments were three new objects a call).
    sampleArg(out) {
        const A = this._arg, x = A[0], z = A[1];
        let alt = A[2];
        // (round 20, drive: the small helpers sstep() and clamp() are written out here, with `q` as their scratch. This
        // function calls them some twenty times for every place sampled, more than the engine compiles into one caller;
        // each call left over handed its fractional numbers over as new objects: about 650 bytes a place, 27 KB a frame)
        let q = 0;
        const s = this.syn, t = this.t;
        if (alt < 0) alt = 0;
        // the cloud field of the air mass itself, drifting with the wind
        NS[0] = (x - this.driftX) / 2500; NS[1] = (z - this.driftZ) / 2500; n2s(this.seed + 20);
        let n = NS[2] * 0.7;
        NS[0] = (x - this.driftX) / 900 + 5; NS[1] = (z - this.driftZ) / 900; n2s(this.seed + 21);
        n += NS[2] * 0.3;
        let cloud = ((q = 0.08 + (s.H - 0.36) * 1.05 + s.unsettled * 0.32 + n * 0.3) < 0 ? 0 : q > 1 ? 1 : q);
        let precip = 0, thunder = 0, hail = 0, fog = 0, dust = 0, dT = 0, gust = 0, shift = 0;
        const list = this.systems;
        for (let i = 0; i < list.length; i++) {
            // (round 23: strength() written out, as the helpers above: its answer was a new number object for every system at
            // every place sampled)
            const sys = list[i], su = (this.t - sys.born) / sys.life;
            if (su <= 0 || su >= 1) continue;
            const k = (q = su / 0.12) < 1 ? ((1 - su) / 0.18 < q ? (1 - su) / 0.18 : q) : (1 - su) / 0.18 < 1 ? (1 - su) / 0.18 : 1;
            if (k <= 0) continue;
            if (sys.kind === 'front') {
                const d = (x - sys.x) * sys.nx + (z - sys.z) * sys.nz, w = sys.w;      // metres ahead of the front
                if (d > w * 2 || d < -w * 6) { if (d < 0) { dT += sys.dT * k; shift += sys.shift * k; } continue; }
                const band = sstep(w * 0.35, -w * 0.05, d) * sstep(-w, -w * 0.55, d);
                // (a line of broken showers rather than one sheet of rain)
                NS[0] = (x * sys.nz - z * sys.nx) / 520; NS[1] = t * 0.4; n2s(sys.id + 40);
                const broken = 0.72 + 0.28 * NS[2];
                precip = Math.max(precip, band * k * sys.peak * broken);
                cloud = Math.max(cloud, sstep(w * 1.9, w * 0.5, d) * sstep(-w * 2.6, -w * 1.2, d) * k);
                if (sys.storms) thunder = Math.max(thunder, band * k * sys.peak * ((q = ((broken) - 0.45) / (0.8 - 0.45)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)));
                const passed = sstep(w * 0.2, -w * 0.8, d);
                dT += sys.dT * passed * k; shift += sys.shift * passed * k; gust += 7 * band * k;
                continue;
            }
            const dx = x - sys.x, dz = z - sys.z, lim = sys.r * 1.7;
            if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
            const d = Math.sqrt(dx * dx + dz * dz) / sys.r;
            if (d >= 1.7) continue;
            if (sys.kind === 'fog') { fog = Math.max(fog, ((q = ((d) - 1) / (0.45 - 1)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * k * sys.peak); continue; }
            if (sys.kind === 'dust') { dust = Math.max(dust, ((q = ((d) - 1.3) / (0.5 - 1.3)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * k * sys.peak); gust += 5 * ((q = ((d) - 1.3) / (0.5 - 1.3)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * k; continue; }
            const core = ((q = ((d) - 1) / (0.3 - 1)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));
            // (one that grows where it stands clouds the sky over before it rains, and rains before it thunders)
            const kc = sys.local ? Math.min(1, k * 2) : k, kp = sys.local ? k * k : k;
            cloud = Math.max(cloud, ((q = ((d) - 1.7) / (0.85 - 1.7)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * kc * (0.75 + 0.25 * sys.peak));
            precip = Math.max(precip, core * kp * sys.peak);
            gust += 6 * core * kp * sys.peak;
            if (sys.kind === 'storm') {
                thunder = Math.max(thunder, ((q = ((d) - 1.0) / (0.35 - 1.0)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * kp * kp * sys.peak);
                if (sys.hail) hail = Math.max(hail, ((q = ((d) - 0.5) / (0.2 - 0.5)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * k);
            }
        }
        // the county: the city holds its warmth at night and makes little fog of its own, the
        // country cools and fogs more; the shore and the sea near it fog in the morning
        let cty = 1, coast = 0;
        if (this.cty) {
            // (cellAt() written out: whole numbers only from here)
            const bb = this.bounds;
            let ci = Math.floor((x - bb.x0) / this.cell), cj = Math.floor((z - bb.z0) / this.cell);
            ci = ci < 0 ? 0 : ci > this.gw - 1 ? this.gw - 1 : ci; cj = cj < 0 ? 0 : cj > this.gh - 1 ? this.gh - 1 : cj;
            ci = cj * this.gw + ci;
            cty = this.cty[ci]; coast = this.coast[ci];
        }
        const C = COUNTY[cty + 1] || COUNTY[2];
        const nightK = ((q = 0.3 + 0.8 * Math.cos((this.hour - 5.5) / 24 * TAU)) < 0 ? 0 : q > 1 ? 1 : q);
        // temperature: season, air mass, the hour (less swing under cloud), height, fronts, rain
        const swing = (3 + 5 * (1 - cloud)) * Math.cos((this.hour - 15) / 24 * TAU);
        let temp = s.tmean + s.Ta + swing - alt * 0.012 + dT - precip * 2.2 + C.warm * (0.4 + 0.6 * nightK);
        NS[0] = t * 9 + x / 700; n1s(this.seed + 30);
        let wind = s.speed * (1 + alt / 500) * (1 + 0.22 * NS[2]) + gust;
        let dir = s.dir + shift;
        let humidity = ((q = s.H + precip * 0.3 - (temp - s.tmean - s.Ta) * 0.02) < 0.08 ? 0.08 : q > 1 ? 1 : q);
        // fog that forms by itself: damp, still air cooling at night, in the low ground
        const radiation = ((q = ((humidity) - 0.66) / (0.84 - 0.66)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * ((q = ((wind) - 5.5) / (1.5 - 5.5)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * nightK * (0.35 + 0.65 * ((q = ((alt) - 140) / (15 - 140)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q))) * C.fog;
        // sea fog: damp air over the cool water drifts onto the shore in the early morning and
        // burns off by late morning (a breeze clears it sooner)
        const morning = ((q = ((this.hour) - 3.5) / (5.5 - 3.5)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * ((q = ((this.hour) - 10.5) / (7.5 - 10.5)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));
        const seaFog = coast * morning * ((q = ((humidity) - 0.5) / (0.78 - 0.5)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * ((q = ((wind) - 7) / (2.5 - 7)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * 0.8;
        fog = Math.max(fog, radiation, seaFog) * (1 - 0.7 * precip);
        if (dust > 0) dust *= this.dryLand(x, z);      // (asked only where there is dust)
        let haze = ((q = ((temp) - 27.5) / (32 - 27.5)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * ((q = ((wind) - 6) / (2.5 - 6)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) * (1 - cloud) * (1 - precip);
        // a kind of weather held everywhere
        if (this.fix && this.fixW > 0) {
            const f = FIXED[this.fix], w = this.fixW;
            // (round 20: lerp() and n1() written out, as the helpers above)
            NS[0] = t * 9; n1s(this.seed + 31);
            cloud += (f.cloud - cloud) * w; precip += (f.precip - precip) * w; fog += (f.fog - fog) * w; wind += (f.wind * (1 + 0.15 * NS[2]) - wind) * w;
            thunder += (f.thunder - thunder) * w; hail += (f.hail - hail) * w; dust += (f.dust - dust) * w; haze += (f.haze - haze) * w;
            if (f.tmin !== undefined && temp < f.tmin) temp = lerp(temp, f.tmin, w);
            if (f.tmax !== undefined && temp > f.tmax) temp = lerp(temp, f.tmax, w);
            if (f.tset !== undefined) temp = lerp(temp, f.tset, w);
        }
        out.temp = temp; out.humidity = humidity; out.pressure = s.P - alt * 0.12; out.wind = wind; out.gust = gust;
        out.wx = Math.sin(dir); out.wz = Math.cos(dir);
        out.cloud = cloud; out.precip = precip; out.thunder = thunder; out.fog = fog; out.dust = dust; out.haze = haze;
        // what falls
        const frozen = ((q = ((temp) - 2.6) / (0.4 - 2.6)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));
        out.hail = precip > 0.3 && temp > 3 ? hail : 0;
        out.snow = precip * frozen; out.rain = precip * (1 - frozen);
        out.ptype = precip < 0.05 ? '' : frozen > 0.85 ? 'snow' : frozen > 0.15 ? 'sleet' : 'rain';
        out.visibility = Math.min(20000 * (1 - 0.6 * haze), 9000 * (1 - 0.86 * out.rain) + 300, 5000 * (1 - 0.97 * out.snow) + 120, 1500 * (1 - fog) * (1 - fog) + 45, 4000 * (1 - dust) * (1 - dust) + 70);
        out.kind = this.classify(out);
        return out;
    }
    classify(o) {
        if (o.thunder > 0.42 && o.precip > 0.35 && o.ptype !== 'snow') return o.hail > 0.45 ? 'hail' : 'storm';
        if (o.hail > 0.45) return 'hail';
        if (o.precip > 0.06) return o.ptype === 'snow' ? 'snow' : o.ptype === 'sleet' ? 'sleet' : o.precip < 0.28 ? 'drizzle' : 'rain';
        if (o.dust > 0.35) return 'dust';
        if (o.fog > 0.55) return 'fog';
        if (o.fog > 0.2) return 'mist';
        if (o.wind >= 13.5) return 'windy';
        if (o.cloud > 0.72) return 'overcast';
        if (o.haze > 0.5) return 'hazy';
        if (o.cloud > 0.3) return 'partly';
        return 'clear';
    }

    // ------------------------------------------------------------ the ground
    cellAt(x, z) {
        const b = this.bounds;
        const i = clamp(Math.floor((x - b.x0) / this.cell), 0, this.gw - 1), j = clamp(Math.floor((z - b.z0) / this.cell), 0, this.gh - 1);
        return j * this.gw + i;
    }
    // Wetness, puddles, snow depth (cm), ice, dryness, recent rain at a place (bilinear).
    groundAt(x, z, out) {
        const b = this.bounds, gw = this.gw, gh = this.gh;
        const fx = clamp((x - b.x0) / this.cell - 0.5, 0, gw - 1.001), fz = clamp((z - b.z0) / this.cell - 0.5, 0, gh - 1.001);
        const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * gw + i;
        const bl = (a) => lerp(lerp(a[k], a[k + 1], u), lerp(a[k + gw], a[k + gw + 1], u), v);
        out.wet = bl(this.wet); out.puddle = bl(this.puddle); out.snow = bl(this.snowD); out.ice = bl(this.ice); out.dry = bl(this.dry); out.rainAcc = bl(this.rainAcc);
        return out;
    }
    groundRow(j, dtH) {
        let q = 0;      // (round 20: scratch of the helpers written out below, as in sample())
        const A = this._arg || (this._arg = new Float64Array(3));
        const b = this.bounds, gw = this.gw, o = this._g || (this._g = new GridSample());      // (round 23: a shape of its own, see GridSample)
        const sunUp = Math.max(0, Math.sin((this.hour - 6) / 12 * Math.PI));
        const z = b.z0 + (j + 0.5) * this.cell;
        for (let i = 0; i < gw; i++) {
            const k = j * gw + i;
            A[0] = b.x0 + (i + 0.5) * this.cell; A[1] = z; A[2] = this.alt[k];
            this.sampleArg(o);
            const sun = sunUp * (1 - o.cloud * 0.8), T = o.temp;
            const rain = o.rain, snow = o.snow;
            // wet: fills in a quarter of an hour of hard rain, dries in a few hours of sun and wind
            let w = this.wet[k] + rain * dtH * 5 + (this.snowD[k] > 0 && T > 1 ? dtH * 0.6 : 0);
            w -= dtH * (0.07 + 0.3 * sun * ((q = T / 22) < 0.2 ? 0.2 : q > 1.6 ? 1.6 : q) + 0.012 * o.wind) * (rain > 0.05 ? 0 : 1);
            this.wet[k] = ((q = w) < 0 ? 0 : q > 1 ? 1 : q);
            // puddles: only once the ground is soaked; they outlast the wet
            let p = this.puddle[k] + (this.wet[k] > 0.75 ? rain * dtH * 2.2 : 0) - dtH * (0.035 + 0.1 * sun) * (rain > 0.05 ? 0 : 1);
            this.puddle[k] = ((q = p) < 0 ? 0 : q > 1 ? 1 : q);
            // snow in centimetres: settles below about one degree, melts in the warmth and in rain
            let sd = this.snowD[k] + (T < 1.2 ? snow * dtH * (9 + 14 * snow) : 0);
            if (T > 0.5) sd -= dtH * ((T - 0.5) * 1.1 + rain * 6 + sun * 1.5);
            // (round 22) the season's own cover: in a city's deep winter a patchy few centimetres lie while it is not mild
            if (this.snowFloor > 0 && T < 14) { const fl = this.snowFloor * (0.62 + 0.38 * this.dryK[k]) * (T < 9 ? 1 : (14 - T) / 5); if (sd < fl) sd = fl; }
            this.snowD[k] = ((q = sd) < 0 ? 0 : q > 70 ? 70 : q);
            // ice: wet ground that freezes, sleet; gone a little above freezing
            let ic = this.ice[k];
            if (T < 0) ic += dtH * (0.5 * this.wet[k] + 1.5 * (o.ptype === 'sleet' ? o.precip : 0) + 0.15 * snow) * ((q = ((T) - 0) / (-3 - 0)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));
            else if (T > 1) ic -= dtH * (0.25 + 0.2 * (T - 1));
            this.ice[k] = ((q = ic) < 0 ? 0 : q > 1 ? 1 : q);
            // how dry the country is: builds over days of heat without rain
            let d = this.dry[k] + dtH * (0.004 + 0.012 * ((q = ((T) - 18) / (32 - 18)) <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q)) + 0.006 * (1 - o.humidity)) * (this.wet[k] < 0.1 ? 1 : 0) - rain * dtH * 0.9 - (this.snowD[k] > 1 ? dtH * 0.2 : 0);
            this.dry[k] = ((q = d) < 0 ? 0 : q > 1 ? 1 : q);
            // rain of the last hours, for the rivers and the drains
            this.rainAcc[k] = ((q = this.rainAcc[k] + rain * dtH * 10 - dtH * 1.1) < 0 ? 0 : q > 60 ? 60 : q);
        }
        this.groundVersion++;
    }
    stepGround(rows) {
        for (let n = 0; n < rows; n++) {
            const j = this.row;
            this.row = (this.row + 1) % this.gh;
            const dtH = this.t - this.rowT[j];
            this.rowT[j] = this.t;
            if (dtH > 0) this.groundRow(j, Math.min(dtH, 0.5));
        }
    }

    // ------------------------------------------------------------ time
    // One step. dtH: game hours (small: a frame); hour: the hour of the day now.
    step(dtH, hour) {
        if (hour !== undefined) this.hour = hour;
        this.t += dtH;
        this.driftX += this.syn.wx * this.travel() * dtH; this.driftZ += this.syn.wz * this.travel() * dtH;
        this.updateSyn();
        this.stepSystems(dtH);
        if (this.fix) {
            this.fixW += clamp(this.fixTarget - this.fixW, -dtH * 2.5, dtH * 2.5);       // a change of setting takes some twenty game minutes
            if (this.fixTarget <= 0 && this.fixW <= 0) { this.fixW = 0; this.fix = null; }
        }
        // (round 15: the ground grid by game time, not by call: the whole grid once every
        // GROUND_PERIOD game hours, a few rows at a time; each row integrates the game time
        // since it was last brought up to date, so the result does not depend on how often
        // this is called. Before, every call stepped 1/24 of the grid whatever the time.)
        if (this.wet && dtH > 0) {
            this.rowOwed = Math.min(this.gh, (this.rowOwed || 0) + dtH / GROUND_PERIOD * this.gh);
            if (!this.groundPumped) this.pumpGround(this.gh);
        }
    }
    // Brings up to date the rows of the ground that are due, at most maxRows of them (the game
    // calls this every frame with a small budget, so the work is spread evenly over frames
    // instead of coming in a lump with each step; set groundPumped to say it does).
    pumpGround(maxRows) {
        if (!this.wet) return 0;
        const rows = Math.min(maxRows, Math.floor(this.rowOwed || 0));
        if (rows > 0) { this.rowOwed -= rows; this.stepGround(rows); }
        return rows;
    }
    // Many hours at once (the tests, a night in hospital): steps of three game minutes.
    advance(hours, hourNow = this.hour) {
        const n = Math.max(1, Math.round(hours / 0.05)), dt = hours / n;
        for (let i = 0; i < n; i++) {
            this.step(dt, (hourNow + (i + 1) * dt) % 24);
            if (this.wet && i % 2 === 1) this.stepGround(this.gh);
        }
        if (this.wet) this.stepGround(this.gh);
    }

    // Hold one kind of weather everywhere (the setting, a hurricane, a blizzard), or let go
    // with null. instant: no transition, and the ground is put in the state that goes with it.
    hold(kind, instant = false, weight = 1) {
        if (kind && !FIXED[kind]) kind = null;
        if (kind) { this.fix = kind; this.fixTarget = weight; if (instant) this.fixW = weight; } else { this.fixTarget = 0; if (instant || this.fixW <= 0) { this.fixW = 0; this.fix = null; } }
        if (instant && this.wet) {
            const f = kind ? FIXED[kind] : null;
            const snowy = !!f && f.tmax !== undefined && f.tmax < 1 && f.precip > 0.1, rainy = !!f && f.precip > 0.1 && !snowy;
            for (let k = 0; k < this.wet.length; k++) {
                if (rainy) { this.wet[k] = 1; this.puddle[k] = Math.max(this.puddle[k], f.precip > 0.4 ? 0.8 : 0.3); this.snowD[k] = 0; this.ice[k] = 0; } else if (snowy) { this.snowD[k] = Math.max(this.snowD[k], kind === 'blizzard' ? 30 : 9); this.wet[k] = 0; } else if (kind) { this.wet[k] = 0; this.puddle[k] = 0; this.snowD[k] = 0; this.ice[k] = 0; }
            }
            this.groundVersion++;
        }
    }

    // A copy that can be run ahead without touching this one (no ground, no lightning).
    fork() {
        const f = Object.create(WeatherSim.prototype);
        Object.assign(f, this);
        f.systems = this.systems.map((s) => sysOf(s, s.id, s.born));
        f.syn = { ...this.syn };
        f.focus = { ...this.focus };
        f._out = makeSample(); f._g = null;
        f.onStrike = null;
        f.wet = null;
        return f;
    }
    // The next `hours` game hours at a place, one entry an hour.
    forecast(x, z, hours = 24) {
        const f = this.fork(), out = [], alt = this.height(x, z);
        for (let h = 1; h <= hours; h++) {
            let precip = 0, wind = 0, kind = 'clear', worst = -1, temp = 0;
            // four looks an hour: a shower that crosses in twenty minutes still shows
            for (let q = 0; q < 4; q++) {
                f.step(0.25, (this.hour + h - 1 + (q + 1) * 0.25) % 24);
                const o = f.sample(x, z, f._out, alt);
                const rank = RANK[o.kind];
                if (rank > worst) { worst = rank; kind = o.kind; }
                precip = Math.max(precip, o.precip); wind = Math.max(wind, o.wind); temp += o.temp / 4;
            }
            const o = f._out;
            out.push({ hour: (this.hour + h) % 24, kind, temp, precip, wind, wx: o.wx, wz: o.wz, cloud: o.cloud });
        }
        return out;
    }
}

// What each county does to the weather over it: warm (degrees kept at night: the city's
// heat), fog (radiation fog by night, times), and how likely a shower or a thunderstorm is
// to grow over it by itself on a warm day (local, times): the hot city sets off afternoon
// storms, the open country more showers.
// (indexed by county + 1)
const COUNTY = [
    { warm: 0, fog: 0.7, shower: 0.6, storm: 0.5 },             // the sea
    { warm: 1.4, fog: 0.45, shower: 0.8, storm: 1.6 },          // Meridian, the city
    { warm: 0.5, fog: 0.85, shower: 1.0, storm: 1.0 },          // Brightwater, the suburbs
    { warm: -0.5, fog: 1.4, shower: 1.45, storm: 1.1 },         // Cedar Fork, the country
];

// which kind of weather an hour is named after when several pass in it
const RANK = { clear: 0, partly: 1, hazy: 2, overcast: 3, mist: 4, windy: 5, drizzle: 6, fog: 7, rain: 8, sleet: 9, snow: 10, dust: 11, storm: 12, hail: 13 };
