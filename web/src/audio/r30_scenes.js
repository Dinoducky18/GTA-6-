// (round 30, sound) Scenes of the sound test for web/test/r30audio.mjs: each is rendered with the game's
// own audio graph into a file (ui/soundtest.js renderScene), measured there, and a clip of it is kept in
// web/test/shots/r30audio/ for listening.
//
//   r30_drive_<engine>   a launch through three gears (the shift cuts), a second on the rev limiter, a lift
//                        (pops on a sporty exhaust, the blow-off on a turbo), idling down
//   r30_view_<out|in>    the same drive heard from behind the car and from its seat
//   r30_slide_<ground>   a slide that starts, wavers and stops on: a dry road, a wet road, dirt, grass, sand
//   r30_scrub            a car pushed wide at the edge of grip, before it squeals
//   r30_knock_<mat>      a car knocks over a lamp post (metal), a bin (plastic), a bench (wood),
//                        a bus shelter (glass), a planter (stone)
//   r30_crash_<n>        the same car crash at 6, 14 and 26 m/s (the energy decides how loud and how bright)
//   r30_store_<use>      walking into a shop (or a restaurant) from the street, a while inside, out again
//   r30_scrape           a car dragged along a wall

import { ENGINES } from './dsp.js';

export const R30_ENGINES = ['v8', 'boxer6', 'i4', 'i4sport', 'diesel4', 'electric'];
export const R30_SLIDES = ['dry', 'wet', 'dirt', 'grass', 'sand'];
export const R30_MATS = { metal: 120, plastic: 15, wood: 60, glass: 300, stone: 350 };
export const R30_CRASH = [6, 14, 26];
const ramp = (t, t0, t1) => Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));

// The engine's revs, the gear, the shift and the load for a drive scene at time t.
// 0..0.9 idle; 0.9..4.0 three gears flat out, each to 92 % of the red line, a 0.18 s shift between;
// 4.0..5.0 held against the limiter; 5.0 lift; 5.0..6.5 coasting down.
function drivePlan(t, idle, red) {
    if (t < 0.9) return { rpm: idle, load: 0, gear: 1, shift: 0, speed: 0 };
    if (t < 4.0) {
        const seg = (4.0 - 0.9) / 3, i = Math.min(2, Math.floor((t - 0.9) / seg)), u = (t - 0.9 - i * seg) / seg;
        const lo = i === 0 ? idle * 1.4 : red * 0.62;
        const shifting = u > 0.94 && i < 2;
        return { rpm: lo + (red * 0.92 - lo) * Math.min(1, u / 0.94), load: 1, gear: i + 1 + (shifting ? 0 : 0), shift: shifting ? 0.12 : 0, speed: 4 + 9 * (i + u) };
    }
    if (t < 5.0) return { rpm: red * 0.995, load: 1, gear: 3, shift: 0, speed: 32 };
    return { rpm: red * (0.99 - 0.6 * ramp(t, 5.0, 6.5)), load: 0, gear: 3, shift: 0, speed: 32 - 6 * ramp(t, 5.0, 6.5) };
}

export function r30Scenes({ standInVehicle }) {
    const quiet = (g, a) => {
        g.world.weather.wind = 0; a.station = -1; a.life.birdT = 1e9; a.life.gullT = 1e9;
        a.ambience.whooshT = 1e9; a.ambience.hornT = 1e9; a.ambience.sirenT = 1e9;
        g.world.plan.district = () => 7; g.world.audioEnclosure = 0.25;
    };
    const quietEngine = (g, a) => { quiet(g, a); a.vehicle.engineMix = 0; a.ambience.bedMix = 0; };
    // the place's beds off altogether (the ambience fader at 0): a knock or a crash alone, to hear how it dies away
    const alone = (g, a) => { quietEngine(g, a); a.settings.ambienceVolume = 0; a.setVolume(a.settings.volume, a.settings.music); };
    // already in the car when the scene starts: no door, no starter in the clip
    const seated = (g, a, kind) => { const v = standInVehicle(g, kind); a.vehicle.last = v; a.vehicle.ignWant = a.vehicle.ignSet = 0; return v; };
    const car = (g, name) => {
        const v = standInVehicle(g, 'saloon');
        const c = ENGINES[name];
        v.engine = name; v.spec = { idle: c.idle, redline: c.redline };
        return v;
    };
    const S = {};
    // ---- drives
    const drive = (name, view) => ({
        title: `Round 30 drive: ${ENGINES[name].label}${view ? ` (heard ${view === 'in' ? 'from the seat' : 'from outside'})` : ''}: three gears, the limiter, a lift`, seconds: 6.5,
        setup(g, a) { quiet(g, a); g.rig.mode = view === 'in' ? 1 : 0; },
        frame(t, dt, g) {
            if (t >= 0.02 && !g.vehicle) { const v = car(g, name); v.speed = 3; }
            const v = g.vehicle;
            if (!v) return;
            const p = drivePlan(t, v.spec.idle, v.spec.redline);
            v.rpm = p.rpm; v.load = p.load; v.controls.throttle = p.load; v.speed = p.speed;
            if (p.shift) { v.shiftTimer = p.shift; v.rpm = v.rpm * 0.97; } else v.shiftTimer = 0;
            // the gear goes up as the shift ends
            const seg = (4.0 - 0.9) / 3;
            v.gear = t < 0.9 ? 1 : Math.min(3, 1 + Math.floor((t - 0.9 + 0.01) / seg));
        },
        info(a) { const V = a.vehicle; return { limits: V.limits, pops: V.pops || 0, view: V.view, shifts: a.shots.shifts || 0, blowoffs: a.shots.blowoffs || 0 }; },
    });
    for (const name of R30_ENGINES) S[`r30_drive_${name}`] = drive(name);
    S.r30_view_out = drive('i4sport', 'out');
    S.r30_view_in = drive('i4sport', 'in');
    // ---- slides
    for (const ground of R30_SLIDES) {
        S[`r30_slide_${ground}`] = {
            title: `Round 30: a slide at 70 km/h on ${ground === 'dry' ? 'a dry road' : ground === 'wet' ? 'a wet road' : ground} (engine off)`, seconds: 4,
            setup(g, a) {
                quietEngine(g, a);
                seated(g, a, 'muscle');
                g.world.weather.wet = ground === 'wet' ? 1 : 0;
                // (the rain itself is not wanted: only the wet road)
                g.world.weather.rain = 0;
            },
            frame(t, dt, g) {
                const v = g.vehicle || standInVehicle(g, 'muscle');
                v.surface = ground === 'dry' || ground === 'wet' ? 'road' : ground;
                v.speed = 20;
                v.skidAmount = t > 0.8 && t < 3.0 ? 0.65 + 0.25 * Math.sin(t * 5.1) : 0;
            },
        };
    }
    S.r30_scrub = {
        title: 'Round 30: a car pushed wide at the edge of grip on a dry road (scrub, no squeal), then a squeal', seconds: 4,
        setup(g, a) { quietEngine(g, a); seated(g, a, 'saloon'); },
        frame(t, dt, g) {
            const v = g.vehicle;
            v.surface = 'road'; v.speed = 18;
            v.skidAmount = t < 0.5 ? 0 : t < 2.4 ? 0.12 : t < 3.4 ? 0.6 : 0;
        },
    };
    // ---- knocks
    for (const [mat, mass] of Object.entries(R30_MATS)) {
        S[`r30_knock_${mat}`] = {
            title: `Round 30: a car knocks over street furniture of ${mat} (${mass} kg)`, seconds: 2.4,
            setup(g, a) { alone(g, a); seated(g, a, 'saloon'); },
            frame(t, dt, g, a) { if (t >= 0.6 && !this.a) { this.a = true; a.knock(mass, mat); } },
            reset() { this.a = false; },
        };
    }
    // ---- crashes by energy
    for (const sp of R30_CRASH) {
        S[`r30_crash_${sp}`] = {
            title: `Round 30: the player's car hits another at ${sp} m/s`, seconds: 2.8,
            setup(g, a) { alone(g, a); seated(g, a, 'saloon'); },
            frame(t, dt, g, a) { if (t >= 0.6 && !this.a) { this.a = true; a.impact(sp, true); } },
            reset() { this.a = false; },
        };
    }
    S.r30_scrape = {
        title: 'Round 30: a car dragged along a wall at 40 km/h', seconds: 3,
        setup(g, a) { quietEngine(g, a); seated(g, a, 'saloon'); },
        frame(t, dt, g) { const v = g.vehicle; v.speed = 11; v.scraping = t > 0.4 && t < 2.4 ? 5 : 0; },
    };
    // ---- stores
    for (const use of ['shop', 'restaurant']) {
        S[`r30_store_${use}`] = {
            title: `Round 30: on foot, into a ${use} from the street, a while inside, out again`, seconds: 7,
            setup(g, a) { quiet(g, a); g.world.plan.district = () => 0; },
            frame(t, dt, g, a) {
                if (t >= 1.0 && !this.a) { this.a = true; a.setSpace({ kind: 'indoor', volume: 260, soft: 0.4, use, id: 42 }); }
                if (t >= 5.5 && !this.b) { this.b = true; a.setSpace(null); }
            },
            reset() { this.a = false; this.b = false; },
            info(a) { return { chimes: a.stores.chimes }; },
        };
    }
    return S;
}
