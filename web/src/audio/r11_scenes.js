// (round 11) Scenes of the sound test for web/test/sound_r11.mjs: each is rendered with the
// game's own audio graph into a file (ui/soundtest.js renderScene) and measured there. The
// sound test registers them (EXTRA_SCENES) with its stand-in game helpers.
//
//   r11_engine_<name>   one engine class: idle, a pull to three quarters of the red line, a lift
//   r11_view_<out|in>   the same pull heard from behind the car and from its seat
//   r11_space_<name>    a car idling and a few sharp knocks, in the open, a tunnel, a garage, a big room
//   r11_place_<name>    on foot in a place at an hour (city noon, beach, swamp day and night, Keys, Miami night)
//   r11_crowd_<n>       n people standing round the listener; r11_panic: they flee from a gunfight
//   r11_heavy           heavy traffic: 140 cars, sirens, a crash, horns (the voice budget)
//   r11_blast           three big explosions close by over an engine at full revs (the master limiter)
//   r11_duck            a mission line spoken over the place (the ambience ducks)
//   r11_slowmo          an engine at steady revs, then the game's clock slowed to a quarter
//   r11_radio           a patrol car standing ten metres away (its radio)

import { DISTRICTS } from '../world/plan.js';
import { ENGINES } from './dsp.js';

export const R11_ENGINES = ['i4', 'i6', 'v6', 'v8', 'v8flat', 'v10', 'boxer6', 'v12', 'electric', 'dieselhd', 'bike4', 'outboard', 'airboat', 'heli'];

const ramp = (t, t0, t1) => Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
const firstOf = (kind, pred = () => true) => { const d = DISTRICTS.find((x) => x.kind === kind && pred(x)); return d ? d.id : 0; };

export function r11Scenes({ standIn, standInVehicle }) {
    const quiet = (g, a) => {
        g.world.weather.wind = 0; a.station = -1; a.life.birdT = 1e9; a.life.gullT = 1e9;
        a.ambience.whooshT = 1e9; a.ambience.hornT = 1e9; a.ambience.sirenT = 1e9;
    };
    // a district of a kind, with the sea on one side or not
    const place = (g, a, kind, hour, coast, pred) => {
        const d = firstOf(kind, pred);
        g.world.plan.district = () => d;
        g.hour = hour;
        g.world.plan.heightAt = coast ? (x) => (x > 40 ? -2 : 3) : () => 10;
        g.world.audioEnclosure = kind === 'towers' || kind === 'downtown' ? 0.7 : 0.1;
    };
    // the engine of a class on a stand-in car
    const car = (g, name, type = 'car') => {
        const v = standInVehicle(g, type === 'car' ? 'saloon' : type);
        const c = ENGINES[name];
        v.engine = name; v.type = type; v.spec = { idle: c.idle, redline: c.redline };
        if (name === 'airboat') { v.airboat = true; v.type = 'boat'; }
        if (name === 'heli') v.type = 'heli';
        return v;
    };
    const S = {};
    for (const name of R11_ENGINES) {
        S[`r11_engine_${name}`] = {
            title: `Round 11 engine: ${ENGINES[name].label}`, seconds: 4.5, setup: quiet,
            frame(t, dt, g) {
                if (t >= 0.05 && !g.vehicle) car(g, name, name === 'bike4' ? 'bike' : name === 'outboard' ? 'boat' : 'car');
                const v = g.vehicle;
                if (!v) return;
                const idle = v.spec.idle, red = v.spec.redline;
                if (t < 1.6) { v.rpm = idle; v.load = 0; } else if (t < 3.4) { v.load = 1; v.rpm = idle + (red * 0.75 - idle) * ramp(t, 1.6, 3.2); } else { v.load = 0; v.rpm = red * (0.75 - 0.4 * ramp(t, 3.4, 4.5)); }
                v.controls.throttle = v.load; v.speed = 10 + 20 * ramp(t, 1.6, 3.4);
            },
            info(a) { return { pops: a.vehicle.pops || 0, view: a.vehicle.view }; },
        };
    }
    for (const view of ['out', 'in']) {
        S[`r11_view_${view}`] = {
            title: `Round 11: a V8 pull heard from ${view === 'in' ? 'the driver\'s seat' : 'behind the car'}`, seconds: 3.5,
            setup(g, a) { quiet(g, a); g.rig.mode = view === 'in' ? 1 : 0; },
            frame(t, dt, g) {
                if (!g.vehicle) car(g, 'v8');
                const v = g.vehicle; v.load = t > 0.8 ? 1 : 0.2; v.rpm = 900 + 4000 * ramp(t, 0.8, 3.2); v.speed = 5 + 20 * ramp(t, 0.8, 3.2); v.controls.throttle = v.load;
            },
        };
    }
    for (const sp of ['open', 'tunnel', 'garage', 'hall']) {
        S[`r11_space_${sp}`] = {
            title: `Round 11 space: ${sp}: an idling car (its boom), then four sharp claps`, seconds: 5,
            setup(g, a) { quiet(g, a); g.world.plan.district = () => 7; g.hour = 3; a.ambience.bedMix = 0; if (sp === 'hall') a.setSpace({ kind: 'indoor', volume: 9000, soft: 0.15 }); else g.world.audioSpace = sp; },
            frame(t, dt, g, a) {
                if (t < 0.95) { if (!g.vehicle) car(g, 'v8'); const v = g.vehicle; v.load = 0.1; v.rpm = 1000; v.speed = 0; } else if (g.vehicle) { g.vehicle = null; g.mode = 'foot'; }
                this.n = this.n || 0;
                const at = [1.6, 2.6, 3.6, 4.4];
                // (a clap close by, in the same space as the listener: a sharp burst to the reverb)
                while (this.n < at.length && t >= at[this.n]) { a.burst(0.5, 2200, 0.04, 'bandpass', 0.8); this.n++; }
            },
            reset() { this.n = 0; },
            info(a) { return { space: a.spaces.name }; },
        };
    }
    const PLACES = {
        city_noon: [(g, a) => place(g, a, 'towers', 13, false, (d) => d.miami !== true)],
        beach_day: [(g, a) => place(g, a, 'beach', 15, true)],
        swamp_day: [(g, a) => place(g, a, 'glades', 14.5, false)],
        swamp_dawn: [(g, a) => place(g, a, 'glades', 6.8, false)],
        swamp_night: [(g, a) => place(g, a, 'glades', 23, false)],
        keys_day: [(g, a) => place(g, a, 'key', 11, true)],
        miami_night: [(g, a) => place(g, a, 'deco', 23, false, (d) => d.miami)],
    };
    for (const [name, [set]] of Object.entries(PLACES)) {
        S[`r11_place_${name}`] = {
            title: `Round 11 place: ${name.replace('_', ' at ')}`, seconds: 7, loops: name === 'miami_night',
            setup(g, a) { quiet(g, a); set(g, a); a.ambience.boatT = name === 'keys_day' ? 0.5 : 1e9; },
            frame(t, dt, g, a) {
                // (the layers move towards the place over a few seconds: begin there)
                if (t === 0) { const pr = a.ambience.prof; a.ambience.slowT = 0; a.ambience.update(0, g, null); for (const k in a.ambience.mix) a.ambience.mix[k] = pr[k] || 0; }
            },
            info(a) { return { place: a.ambience.place, mix: { ...a.ambience.mix }, census: a.census(), bars: a.ambience.bars.filter((b) => b.cell).length, boat: a.ambience.boat.dur > 0 || a.ambience.boat.t > 0 }; },
        };
    }
    const peds = (g, n, flee) => {
        g.peds = { list: [] };
        for (let i = 0; i < n; i++) {
            const ang = i * 2.39996, r = 4 + 26 * ((i * 0.618) % 1);
            g.peds.list.push({ x: Math.cos(ang) * r, z: Math.sin(ang) * r, y: 0, mode: flee ? 'flee' : 'idle', speed: 0, phase: 0, slot: i });
        }
    };
    for (const n of [0, 3, 12, 30]) {
        S[`r11_crowd_${n}`] = {
            title: `Round 11 crowd: ${n} people round the listener`, seconds: 5,
            setup(g, a) { quiet(g, a); g.world.plan.district = () => 7; g.hour = 3; peds(g, n, false); },
            frame() {},
            info(a) { return { people: a.crowd.count, near: a.crowd.near }; },
        };
    }
    S.r11_panic = {
        title: 'Round 11 crowd: twenty people flee from a gunfight', seconds: 6,
        setup(g, a) { quiet(g, a); g.world.plan.district = () => 7; g.hour = 3; peds(g, 20, false); },
        frame(t, dt, g, a) {
            if (t > 1.5 && !this.fled) { this.fled = true; for (const p of g.peds.list) p.mode = 'flee'; }
            if (this.fled) for (const p of g.peds.list) { const l = Math.hypot(p.x, p.z) || 1; p.x += p.x / l * 5 * dt; p.z += p.z / l * 5 * dt; p.phase += dt * 14; p.speed = 5; p.cur = 5; }
        },
        reset() { this.fled = false; },
        info(a) { return { screams: a.crowd.stats.screams, panic: a.crowd.panic }; },
    };
    S.r11_heavy = {
        title: 'Round 11: heavy traffic, 140 cars, three patrol cars wailing, a crash and horns', seconds: 6,
        setup(g, a) {
            quiet(g, a); g.world.plan.district = () => firstOf('towers'); g.hour = 17; g.world.audioEnclosure = 0.8;
            const kinds = ['saloon', 'hatch', 'suv', 'pickup', 'van', 'muscle', 'super', 'taxi', 'bus', 'semi', 'model3', 'p911', 'huracan', 'supra'];
            for (let i = 0; i < 140; i++) { const ang = i * 2.39996, r = 8 + 220 * ((i * 0.618) % 1); g.traffic.agents.push({ x: Math.cos(ang) * r, z: Math.sin(ang) * r, v: 4 + (i % 9), yaw: ang, kind: kinds[i % kinds.length] }); }
            for (let i = 0; i < 4; i++) g.police.units.push({ car: { siren: true, group: { position: { x: 40 + i * 30, y: 0, z: -30 + i * 15 } }, vel: { x: -10, y: 0, z: 0 }, speed: 10 } });
            peds(g, 25, false);
        },
        frame(t, dt, g, a) {
            for (const ag of g.traffic.agents) { ag.x += Math.sin(ag.yaw) * ag.v * dt; ag.z += Math.cos(ag.yaw) * ag.v * dt; }
            for (const u of g.police.units) u.car.group.position.x += u.car.vel.x * dt;
            if (t > 2 && !this.crash) { this.crash = true; a.at(12, 0.5, 8).impact(28, false, 'car'); }
            if (t > 1 && t < 5 && Math.floor(t * 3) !== Math.floor((t - dt) * 3)) g.traffic.honks.push({ x: 20 * Math.cos(t * 3), z: 20 * Math.sin(t * 3) });
            const c = a.census();
            this.max = Math.max(this.max || 0, c.voices);
        },
        reset() { this.crash = false; this.max = 0; },
        info(a) { return { census: a.census(), maxVoices: this.max }; },
    };
    S.r11_blast = {
        title: 'Round 11: three big explosions close by over an engine at the red line and the radio', seconds: 5,
        setup(g, a) { quiet(g, a); g.world.plan.district = () => firstOf('towers'); g.world.audioEnclosure = 0.8; },
        frame(t, dt, g, a) {
            if (!g.vehicle) car(g, 'v8');
            const v = g.vehicle; v.load = 1; v.rpm = 6200; v.speed = 30;
            this.n = this.n || 0;
            const at = [0.8, 1.1, 2.4];
            while (this.n < at.length && t >= at[this.n]) { a.explosion(4 + this.n * 3, 0, -3, 3); this.n++; }
        },
        reset() { this.n = 0; },
    };
    S.r11_duck = {
        title: 'Round 11: a mission line over a busy street (the ambience ducks under it)', seconds: 6,
        // (the browser's speech is not used offline: a line is "on air" from 2.5 to 4.5 s, and the speech queue is held still)
        setup(g, a) { quiet(g, a); place(g, a, 'deco', 15, true); peds(g, 15, false); a.speech.update = () => {}; },
        frame(t, dt, g, a) { a.speech.talking = t > 2.5 && t < 4.5 ? { kind: 'mission' } : null; },
    };
    // the same street with no line spoken: the reference the ducking is measured against
    S.r11_duck_ref = { ...S.r11_duck, title: 'Round 11: the same busy street with no line spoken', frame(t, dt, g, a) { a.speech.talking = null; } };
    S.r11_fader = {
        title: 'Round 11: the faders: a crowd and an idling car; ambience to zero at 2 s, effects to zero at 4 s', seconds: 6,
        setup(g, a) { quiet(g, a); g.world.plan.district = () => 7; g.hour = 3; peds(g, 12, false); },
        frame(t, dt, g, a) {
            if (!g.vehicle) { car(g, 'v8'); a.vehicle.engineMix = 0.08; }
            const v = g.vehicle; v.load = 0.2; v.rpm = 1500; v.speed = 0;
            const amb = t < 2 ? 1 : 0, fx = t < 4 ? 1 : 0;
            if (a.settings.ambienceVolume !== amb || a.settings.sfxVolume !== fx) { a.settings.ambienceVolume = amb; a.settings.sfxVolume = fx; a.setVolume(0.8, 0.5); }
        },
    };
    S.r11_slowmo = {
        title: 'Round 11: an engine at steady revs, then the clock slowed to a quarter', seconds: 4,
        setup: quiet,
        frame(t, dt, g, a) {
            if (!g.vehicle) car(g, 'v8');
            const v = g.vehicle; v.load = 0.7; v.rpm = 4000; v.speed = 20;
            if (t > 2 && !this.slow) { this.slow = true; a.setTimeScale(0.25); }
        },
        reset() { this.slow = false; },
    };
    S.r11_radio = {
        title: 'Round 11: a patrol car standing ten metres away, its radio on', seconds: 9,
        setup(g, a) { quiet(g, a); g.world.plan.district = () => 7; g.hour = 3; g.police.units.push({ car: { siren: false, group: { position: { x: 8, y: 0, z: -6 } }, vel: { x: 0, y: 0, z: 0 }, speed: 0 } }); a.crowd.radioT = 0.5; },
        frame() {},
        info(a) { return { calls: a.crowd.stats.calls }; },
    };
    void standIn;
    return S;
}
