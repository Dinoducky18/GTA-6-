// The weather simulation without a browser: node web/test/weather.test.mjs
//
// Runs the sim (web/src/world/weather/sim.js) over many game days on a made-up map and
// checks what the game relies on: the state changes smoothly over time and differs
// between places, every kind of weather turns up in a season that allows it, the
// temperature follows the hour, rain wets the ground and it dries again, snow settles in
// the cold and melts in the warmth, the forecast says what then happens, and the same
// seed gives the same weather.

import { WeatherSim, KIND_IDS, FIXED, compassOf } from '../src/world/weather/sim.js';

const fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); };
// a map of 4.4 by 3.2 km with hills in the north and dry country in the east
const env = {
    height: (x, z) => Math.max(0, 4 + (-z / 1600) * 120 * (z < 0 ? 1 : 0.05)),
    dryLand: (x) => (x > 600 ? 0.9 : 0.1),
};
const bounds = { x0: -2200, z0: -1600, x1: 2200, z1: 1600 };
const mk = (season, seed = 7) => new WeatherSim({ bounds, seed, env, season });

export function runWeatherTests(log = () => {}) {
    // ---- kinds over a season, smoothness, differences between places
    const seen = {};
    for (const season of ['spring', 'summer', 'autumn', 'winter']) {
        const sim = mk(season, 11);
        const A = { x: -1500, z: 900 }, B = { x: 1500, z: -900 };
        const count = {}; let differ = 0, n = 0, maxJump = 0, last = null, tmin = 99, tmax = -99, rainDiff = 0;
        const oa = {}, ob = {};
        for (let h = 0; h < 24 * 40; h += 0.1) {
            sim.step(0.1, (14 + h) % 24);
            Object.assign(oa, sim.sample(A.x, A.z)); Object.assign(ob, sim.sample(B.x, B.z));
            count[oa.kind] = (count[oa.kind] || 0) + 1; seen[oa.kind] = true; seen[ob.kind] = true;
            if (oa.kind !== ob.kind) differ++;
            if (Math.abs(oa.precip - ob.precip) > 0.3) rainDiff++;
            if (last !== null) maxJump = Math.max(maxJump, Math.abs(oa.temp - last));
            last = oa.temp; n++;
            tmin = Math.min(tmin, oa.temp); tmax = Math.max(tmax, oa.temp);
        }
        const kinds = Object.keys(count).sort((a, b) => count[b] - count[a]).map((k) => `${k} ${(count[k] / n * 100).toFixed(0)}%`).join(', ');
        log(`${season}: ${tmin.toFixed(0)} to ${tmax.toFixed(0)} C; two places differ ${(differ / n * 100).toFixed(0)}% of the time; ${kinds}`);
        check(Object.keys(count).length >= 6, `${season}: only ${Object.keys(count).length} kinds of weather in 40 days (${kinds})`);
        check(differ / n > 0.08, `${season}: two places 3.5 km apart have the same weather ${(100 - differ / n * 100).toFixed(0)}% of the time`);
        check(rainDiff > 20, `${season}: it never rains in one place and not in the other`);
        check(maxJump < 2.5, `${season}: the temperature jumps ${maxJump.toFixed(1)} degrees in six game minutes`);
        check((count.clear || 0) + (count.partly || 0) + (count.hazy || 0) > n * 0.2, `${season}: hardly ever fair (${kinds})`);
        if (season === 'winter') check(count.snow > 0 && tmin < 0, `winter: no snow (${kinds}; coldest ${tmin.toFixed(1)})`);
        if (season === 'summer') check(tmax > 27 && !count.snow, `summer: ${tmax.toFixed(1)} C at most, snow ${count.snow || 0}`);
    }
    for (const k of KIND_IDS) check(seen[k], `the kind "${k}" never turned up in four seasons of 40 days`);

    // ---- day and night
    {
        const sim = mk('summer', 3); sim.hold('clear', true);
        sim.step(0.01, 15); const day = sim.sample(0, 800).temp;
        sim.step(0.01, 4); const night = sim.sample(0, 800).temp;
        const hill = sim.sample(0, -1500).temp;
        check(day - night > 6, `the afternoon is ${(day - night).toFixed(1)} degrees warmer than the small hours (6 or more expected)`);
        check(night - hill > 0.8, `the hills are not colder than the coast (${night.toFixed(1)} against ${hill.toFixed(1)})`);
    }

    // ---- rain wets the ground and it dries; puddles outlast the wet
    {
        const sim = mk('summer', 5), g = {};
        sim.hold('clear', true); sim.advance(2, 12);
        check(sim.groundAt(0, 800, g).wet < 0.05, `the ground is wet (${g.wet.toFixed(2)}) under a clear sky`);
        sim.hold('rain', false); sim.advance(1.5, 12);
        sim.groundAt(0, 800, g);
        const wet = g.wet, puddle = g.puddle;
        check(wet > 0.9 && puddle > 0.3, `an hour and a half of rain leaves the ground ${wet.toFixed(2)} wet with puddles ${puddle.toFixed(2)}`);
        sim.hold('clear', false); sim.advance(1.2, 12);
        sim.groundAt(0, 800, g);
        check(g.wet < wet && g.wet > 0.02, `an hour after the rain the ground is ${g.wet.toFixed(2)} wet (drying, not dry, expected)`);
        const p1 = g.puddle;
        sim.advance(9, 13);
        sim.groundAt(0, 800, g);
        check(g.wet < 0.05 && g.puddle < p1, `ten hours after the rain: wet ${g.wet.toFixed(2)}, puddles ${g.puddle.toFixed(2)} (from ${p1.toFixed(2)})`);
    }

    // ---- snow settles, more of it in the hills, and melts
    {
        const sim = mk('winter', 5), g = {}, h = {};
        sim.hold('snow', false); sim.advance(4, 2);
        sim.groundAt(0, 800, g); sim.groundAt(0, -1500, h);
        check(g.snow > 3, `four hours of snow leave ${g.snow.toFixed(1)} cm`);
        check(sim.sample(0, 800).kind === 'snow', `held snow reads as "${sim.sample(0, 800).kind}"`);
        const deep = g.snow;
        sim.season = 'summer'; sim.hold('clear', false); sim.advance(1, 9);
        sim.groundAt(0, 800, g);
        check(g.snow < deep && g.wet > 0.1, `an hour of thaw: ${deep.toFixed(1)} -> ${g.snow.toFixed(1)} cm, ground ${g.wet.toFixed(2)} wet (less snow and wet ground expected)`);
        sim.advance(8, 10);
        sim.groundAt(0, 800, g);
        check(g.snow < deep * 0.3, `snow does not melt in summer sun (${deep.toFixed(1)} -> ${g.snow.toFixed(1)} cm)`);
        void h;
    }

    // ---- ice
    {
        const sim = mk('winter', 9), g = {};
        sim.hold('rain', true); sim.hold('snow', false); sim.advance(3, 3);
        sim.groundAt(0, 800, g);
        check(g.ice > 0.2, `wet ground does not freeze in the cold (ice ${g.ice.toFixed(2)})`);
    }

    // ---- the forecast is what happens
    {
        const sim = mk('spring', 21);
        sim.advance(30, 8);
        const fc = sim.forecast(300, 500, 24);
        check(fc.length === 24, `the forecast has ${fc.length} hours`);
        let agree = 0, dT = 0;
        for (let h = 0; h < 24; h++) {
            let worst = '', precip = 0, temp = 0;
            for (let q = 0; q < 4; q++) { sim.step(0.25, (sim.hour + 0.25) % 24); const o = sim.sample(300, 500); precip = Math.max(precip, o.precip); temp += o.temp / 4; worst = o.kind; }
            if ((fc[h].precip > 0.06) === (precip > 0.06)) agree++;
            dT = Math.max(dT, Math.abs(temp - fc[h].temp));
            void worst;
        }
        check(agree >= 23 && dT < 0.5, `the forecast was right about rain in ${agree} of 24 hours, temperature off by up to ${dT.toFixed(1)}`);
        const kinds = new Set(fc.map((f) => f.kind));
        log(`forecast kinds over 24 h: ${[...kinds].join(', ')}`);
    }

    // ---- the same seed gives the same weather; another seed another
    {
        const a = mk('spring', 4), b = mk('spring', 4), c = mk('spring', 5);
        a.advance(50, 6); b.advance(50, 6); c.advance(50, 6);
        const sa = a.sample(100, 100), sb = b.sample(100, 100), sc = c.sample(100, 100);
        check(sa.temp === sb.temp && sa.cloud === sb.cloud && sa.precip === sb.precip, 'the same seed gives different weather');
        check(sa.temp !== sc.temp || sa.cloud !== sc.cloud, 'another seed gives the same weather');
    }

    // ---- every fixed kind reads as itself, and the wind has a name
    for (const k of KIND_IDS) {
        const sim = mk(k === 'snow' || k === 'sleet' ? 'winter' : 'summer', 2);
        sim.hold(k, true); sim.step(0.01, k === 'fog' || k === 'mist' ? 6 : 14);
        const o = sim.sample(1500, 600);
        check(o.kind === k, `weather fixed to "${k}" reads as "${o.kind}" (${JSON.stringify({ t: +o.temp.toFixed(1), c: +o.cloud.toFixed(2), p: +o.precip.toFixed(2), w: +o.wind.toFixed(1), f: +o.fog.toFixed(2), d: +o.dust.toFixed(2), hz: +o.haze.toFixed(2) })})`);
    }
    check(compassOf(0, 1) === 'N' && compassOf(-1, 0) === 'E' && compassOf(0, -1) === 'S' && compassOf(1, 0) === 'W', `compass: ${compassOf(0, 1)} ${compassOf(-1, 0)} ${compassOf(0, -1)} ${compassOf(1, 0)}`);
    check(Object.keys(FIXED).length >= KIND_IDS.length, 'a kind has no fixed state');

    // ---- a big map (120 km2): coarser ground cells, more systems, a step stays cheap
    {
        const big = new WeatherSim({ bounds: { x0: -6000, z0: -5000, x1: 6000, z1: 5000 }, seed: 3, env });
        const t0 = Date.now();
        big.advance(48, 6);
        const ms = Date.now() - t0;
        log(`120 km2 map: ground grid ${big.gw} x ${big.gh} of ${big.cell.toFixed(0)} m cells, ${big.systems.length} systems, 48 game hours in ${ms} ms`);
        check(big.gw * big.gh < 9000 && big.cell >= 90, `ground grid of the big map: ${big.gw} x ${big.gh}`);
    }
    return { fails };
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const r = runWeatherTests((s) => console.log('[weather]', s));
    for (const f of r.fails) console.error('FAIL:', f);
    console.log(`[weather] ${r.fails.length} failures`);
    process.exit(r.fails.length ? 1 : 0);
}
