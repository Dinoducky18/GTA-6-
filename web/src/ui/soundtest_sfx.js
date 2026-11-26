// The scenes of the sound-effects accuracy test (web/test/sfx_accuracy.mjs): one sound class
// each, rendered with the game's own audio graph like the scenes of soundtest.js (and kept
// apart from them, so that the older test is not slowed down). Each scene is a small script:
// where the listener and the source are, when each sound starts. soundtest.js hands in
// its stand-ins (the game, a vehicle, a world with walls).

export function makeSfxScenes(H) {
    const { standInVehicle, calm, ramp, quietEngine, GunAudio, SHOT_KINDS } = H;
    const S = {};
    // the place the sound is heard in: open country, among houses, between tall buildings, in
    // a tunnel, or in a small room (the reverb is made at start-up: this only switches to it)
    const setPlace = (g, a, key) => {
        a.ambience.bedMix = 0;
        if (key === 'room') { a.setSpace({ kind: 'indoor', volume: 40, soft: 0.35 }); return; }
        g.world.audioEnclosure = key === 'canyon' ? 0.8 : key === 'suburb' ? 0.25 : 0.05;
        if (key === 'underpass') a.ambience.overhead = () => true;
        a.spaces.use(key, true);
    };
    const at = (list, state, t, fn) => { while (state.n < list.length && t >= list[state.n][0]) { fn(list[state.n]); state.n++; } };

    // ---- guns: one shot of every class, 20 m away in the open
    for (const kind of SHOT_KINDS) {
        S[`gun_${kind}`] = {
            title: `A ${kind} shot 20 m away in open country`, seconds: 2.2,
            setup(g, a) { calm(g, a); setPlace(g, a, 'open'); this.gun = new GunAudio(a); },
            frame(t) { if (t >= 0.3 && !this.a) { this.a = true; this.gun.at({ x: 20, y: 1.4, z: 0 }).shot(kind); } },
            reset() { this.a = false; },
        };
    }
    S.gun_silenced = {
        title: 'A suppressed pistol 20 m away', seconds: 2.2,
        setup(g, a) { calm(g, a); setPlace(g, a, 'open'); this.gun = new GunAudio(a); },
        frame(t) { if (t >= 0.3 && !this.a) { this.a = true; this.gun.at({ x: 20, y: 1.4, z: 0 }).shot('pistol', true); } },
        reset() { this.a = false; },
    };
    // ---- the same rifle shot in each kind of place
    for (const place of ['open', 'suburb', 'canyon', 'underpass', 'room']) {
        S[`gunplace_${place}`] = {
            title: `The player fires a rifle: ${place}`, seconds: 3.4,
            setup(g, a) { calm(g, a); setPlace(g, a, place); this.gun = new GunAudio(a); },
            frame(t, dt, g, a) {
                if (place === 'underpass') a.ambience.space = 'underpass';
                if (t >= 0.5 && !this.a) { this.a = true; this.gun.shot('rifle'); }
            },
            reset() { this.a = false; },
        };
    }
    // ---- the same rifle shot at three distances (the sound arrives late and dull)
    for (const d of [20, 120, 480]) {
        S[`gundist_${d}`] = {
            title: `A rifle shot ${d} m away`, seconds: 3.2,
            setup(g, a) { calm(g, a); setPlace(g, a, 'open'); this.gun = new GunAudio(a); },
            frame(t) { if (t >= 0.3 && !this.a) { this.a = true; this.gun.at({ x: d, y: 1.4, z: 0 }).shot('rifle'); } },
            reset() { this.a = false; },
        };
    }
    // ---- full auto: a stream of separate shots from 15 m
    for (const [kind, rpm] of [['rifle', 750], ['smg', 1100], ['minigun', 3000]]) {
        S[`gunauto_${kind}`] = {
            title: `${kind} on full auto, ${rpm} rounds a minute, 1.6 s, from 15 m`, seconds: 2.4,
            setup(g, a) { calm(g, a); setPlace(g, a, 'suburb'); this.gun = new GunAudio(a); },
            frame(t, dt, g, a) {
                while (this.next < 1.8 && t >= this.next) { this.gun.at({ x: 15, y: 1.4, z: 0 }).shot(kind); this.n++; this.next += 60 / rpm; }
                this.maxBusy = Math.max(this.maxBusy, a.space.census().shots);
            },
            reset() { this.next = 0.2; this.n = 0; this.maxBusy = 0; },
            info(a) { return { fired: this.n, maxBusy: this.maxBusy, dropped: a.space.stats.dropped, nodes: this.gun.stats ? this.gun.stats.nodes : 0, peakPlaying: a.stats.peakPlaying }; },
        };
    }
    // ---- what a bullet hits, 6 m away
    S.hit_mats = {
        title: 'Bullets hitting metal, glass, concrete, wood, earth, a body and water, 6 m away', seconds: 5,
        setup(g, a) { calm(g, a); setPlace(g, a, 'open'); this.gun = new GunAudio(a); },
        frame(t) {
            at(this.list, this, t, ([, kind]) => this.gun.at({ x: 6, y: 1, z: 0 }).hit(kind, 1));
        },
        reset() { this.n = 0; this.list = [[0.3, 'metal'], [1.0, 'glass'], [1.7, 'wall'], [2.4, 'wood'], [3.1, 'dirt'], [3.8, 'body'], [4.4, 'water']]; },
    };
    // ---- footsteps by surface, walking and running, 3 m away
    const SURF = ['asphalt', 'grass', 'sand', 'wood', 'gravel', 'metal'];
    S.steps = {
        title: 'Footsteps 3 m away on six surfaces: three at a walk, three at a run', seconds: 2.4 * SURF.length + 0.4,
        setup(g, a) { calm(g, a); setPlace(g, a, 'open'); },
        frame(t, dt, g, a) {
            at(this.list, this, t, ([, surf, k]) => a.at(3, 0.05, 0).footstep(surf, k));
        },
        reset() {
            this.n = 0; this.list = [];
            SURF.forEach((s, i) => {
                const t0 = 0.2 + i * 2.4;
                for (let j = 0; j < 3; j++) this.list.push([t0 + 0.52 * j, s, 0.6]);
                for (let j = 0; j < 3; j++) this.list.push([t0 + 1.55 + 0.29 * j, s, 1.25]);
            });
        },
    };
    // ---- explosions
    S.explosion_near = {
        title: 'An explosion 20 m away', seconds: 6, setup(g, a) { calm(g, a); setPlace(g, a, 'open'); },
        frame(t, dt, g, a) { if (t >= 0.3 && !this.a) { this.a = true; a.at(20, 1, 0).explosion(1); } },
        reset() { this.a = false; },
    };
    S.explosion_far = {
        title: 'An explosion 300 m away', seconds: 6, setup(g, a) { calm(g, a); setPlace(g, a, 'open'); },
        frame(t, dt, g, a) { if (t >= 0.3 && !this.a) { this.a = true; a.at(300, 1, 0).explosion(1); } },
        reset() { this.a = false; },
    };
    S.explosion_close = {
        title: 'A big explosion 8 m away with a car idling: the engine ducks, the ears ring', seconds: 8,
        setup(g, a) { quietEngine(g, a); setPlace(g, a, 'open'); a.vehicle.engineMix = 1; },
        frame(t, dt, g, a) {
            if (!g.vehicle) standInVehicle(g, 'saloon');
            if (t >= 1.0 && !this.a) { this.a = true; a.at(8, 1, 0).explosion(1.5); }
            if (t > 0.5) this.minDuck = Math.min(this.minDuck, a.duckSet === undefined ? 1 : a.duckSet);
        },
        reset() { this.a = false; this.minDuck = 1; },
        info(a) { return { minDuck: this.minDuck }; },
    };
    // ---- crashes by speed, then into a wall and into water
    S.impact_scale = {
        title: 'Crashes at 4, 8, 14 and 22 m/s, into a wall at 22 m/s, into water', seconds: 6.4, setup: calm,
        frame(t, dt, g, a) { at(this.list, this, t, ([, v, mat]) => a.impact(v, true, mat)); },
        reset() { this.n = 0; this.list = [[0.3, 4], [1.2, 8], [2.1, 14], [3.0, 22], [4.0, 22, 'wall'], [5.2, 14, 'water']]; },
    };
    // ---- the tyres on four surfaces at 72 km/h
    S.tyres_surface = {
        title: 'Tyres at 72 km/h: a dry road, a wet road, grass, sand', seconds: 6.4, setup: quietEngine,
        frame(t, dt, g) {
            const v = g.vehicle || standInVehicle(g, 'saloon');
            v.speed = 20;
            const seg = Math.min(3, Math.floor((t - 0.2) / 1.5));
            g.world.weather.wet = seg === 1 ? 1 : 0;
            g.world.plan.nearestRoad = seg <= 1 ? () => ({ dist: 0 }) : () => null;
            g.world.plan.heightAt = () => (seg === 3 ? 1 : 10);
        },
    };
    // ---- squeal follows the slip, not the speed
    S.squeal_slip = {
        title: 'Squeal: fast with no slip, then slip 0.35, 0.9, slow with slip 0.8, fast with none', seconds: 6.4, setup: quietEngine,
        frame(t, dt, g) {
            const v = g.vehicle || standInVehicle(g, 'muscle');
            const seg = Math.min(4, Math.floor((t - 0.2) / 1.2));
            v.speed = [30, 30, 30, 8, 40][Math.max(0, seg)];
            v.skidAmount = [0, 0.35, 0.9, 0.8, 0][Math.max(0, seg)];
        },
    };
    // ---- wind with the windows shut and then open
    S.wind_windows = {
        title: 'Wind at 108 km/h in a car: windows shut, then open', seconds: 4.6, setup: quietEngine,
        frame(t, dt, g) {
            const v = g.vehicle || standInVehicle(g, 'saloon');
            v.speed = 30; v.windowsDown = t > 2.4;
        },
    };
    // ---- the suspension
    S.bumps = {
        title: 'Driving at 72 km/h over a bump and off a kerb (airborne for 0.5 s)', seconds: 4,
        setup: quietEngine,
        frame(t, dt, g) {
            const v = g.vehicle || standInVehicle(g, 'saloon');
            v.speed = 20; v.vel.y = 0; v.groundedCount = 4;
            if (t > 0.9 && t < 0.95) v.vel.y = 2.6;            // a jolt
            if (t > 2.0 && t < 2.5) { v.groundedCount = 0; v.vel.y = -3; }
        },
    };
    // ---- a car scraping along a wall: slowly, then fast
    S.scrape_speed = {
        title: 'A car scraping along a wall: at 3 m/s, then at 9 m/s of sliding', seconds: 3.4, setup: quietEngine,
        frame(t, dt, g) {
            const v = g.vehicle || standInVehicle(g, 'saloon');
            v.speed = 6; v.scraping = t > 0.4 && t < 1.5 ? 3 : t > 1.9 && t < 3.0 ? 9 : 0;
        },
    };
    // ---- the siren of a car going by at 30 m/s
    S.siren_pass30 = {
        title: 'A police car with its siren on drives past at 108 km/h, eight metres in front', seconds: 8, stereo: true,
        setup(g, a) { calm(g, a); g.police.units.push({ car: { siren: true, group: { position: { x: -120, y: 0, z: -8 } }, vel: { x: 30, y: 0, z: 0 } } }); },
        frame(t, dt, g) { g.police.units[0].car.group.position.x = -120 + 30 * t; },
    };
    // ---- horns by vehicle
    for (const [name, kind] of [['car', 'saloon'], ['truck', 'pickup'], ['bike', 'bike'], ['boat', 'boat']]) {
        S[`horn_${name}`] = {
            title: `The horn of a ${name}`, seconds: 1.8, setup: quietEngine,
            frame(t, dt, g) { const v = g.vehicle || standInVehicle(g, kind); v.horn = t > 0.3 && t < 1.3; },
        };
    }
    // ---- rain on the ground and on a car's roof
    S.rain_car = {
        title: 'Rain heard from inside a car with the windows up', seconds: 4,
        setup(g, a) { quietEngine(g, a); g.world.audioEnclosure = 0.1; },
        frame(t, dt, g) { if (!g.vehicle) standInVehicle(g, 'saloon'); g.world.weather.rain = ramp(t, 0, 0.3); g.world.weather.wet = 1; },
    };
    // ---- everything at once
    S.mix_worst = {
        title: 'A V8 at the red line, a slide, wind, rain, thunder, an explosion, guns, a crash, glass, the horn, a siren and the radio, all at once', seconds: 5,
        setup(g, a) {
            calm(g, a); setPlace(g, a, 'canyon'); a.station = 0; a.radio.skipIntro = true;
            g.world.weather.rain = 1; g.world.weather.wet = 1; g.world.weather.wind = 0.8; a.ambience.bedMix = 1;
            g.police.units.push({ car: { siren: true, group: { position: { x: 20, y: 0, z: 10 } }, vel: { x: 0, y: 0, z: 0 } } });
            this.gun = new GunAudio(a);
        },
        frame(t, dt, g, a) {
            const v = g.vehicle || standInVehicle(g, 'muscle');
            v.speed = 45; v.load = 1; v.controls.throttle = 1; v.rpm = v.spec.redline * 0.98; v.skidAmount = 0.9; v.horn = t > 0.5; v.turboWhine = 1;
            if (t >= 0.3 && !this.th) { this.th = true; a.thunder(120); }
            if (t >= 1.0 && !this.ex) { this.ex = true; a.at(12, 1, 3).explosion(1.8); a.impact(26, true); a.shatter('tempered', 1, 1); }
            while (this.next < 4.5 && t >= this.next) {
                const kind = ['rifle', 'shotgun', 'smg', 'sniper'][this.n % 4];
                this.gun.at({ x: 6 + (this.n % 3) * 4, y: 1.4, z: -3 }).shot(kind); this.n++; this.next += 0.07;
                if (this.n % 5 === 0) a.at(2, 0.05, 1).footstep('asphalt', 1.2);
            }
        },
        reset() { this.th = false; this.ex = false; this.next = 0.2; this.n = 0; },
    };
    return S;
}
