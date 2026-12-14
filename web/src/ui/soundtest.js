// The sound test: a screen where every sound of the game can be tried by hand, and the
// same scenes rendered to a file. It is reached from the settings ("Sound test") and by
// opening the page with #soundtest after its name, which shows only this screen.
//
// It drives the real GameAudio with a stand-in for the game: just the handful of things
// the audio reads each frame (a vehicle's revs and speed, the weather, where the camera
// is). web/test/audio.mjs calls renderScene() for each scene, saves the result as WAV
// and measures it; "Save as WAV" on the screen saves the same file from the browser.

import { GameAudio } from '../audio/audio.js';
import { EngineSynth } from '../audio/engine.js';
import { ENGINES, engineFor } from '../audio/dsp.js';
import { STATIONS } from '../audio/radio.js';
import { GunAudio, SHOT_KINDS } from '../audio/gun_audio.js';
import { makeSfxScenes } from './soundtest_sfx.js';
import { r11Scenes } from '../audio/r11_scenes.js';      // (round 11, sound: the scenes of web/test/sound_r11.mjs)
import { r30Scenes } from '../audio/r30_scenes.js';      // (round 30, sound: the scenes of web/test/r30audio.mjs)

const SPEC = { saloon: [800, 6600], taxi: [800, 6600], hatch: [850, 6800], suv: [750, 6400], pickup: [700, 6000], van: [750, 4800], muscle: [750, 6500], super: [1000, 8500], police: [800, 6500] };
const CAR_NAMES = { saloon: 'Toyota Camry (inline four)', hatch: 'Volkswagen Golf (turbo four)', suv: 'Jeep Grand Cherokee (V6)', pickup: 'Ford F-150 (V8)', van: 'Ford Transit (diesel)', muscle: 'Chevrolet Camaro (V8)', super: 'Lamborghini Aventador (V12)', police: 'Police Interceptor (V8)', bike: 'Motorbike (inline four)', boat: 'Boat (outboard V6)', plane: 'Cessna (flat four)', jet: 'Jet fighter' };

// ---------------------------------------------------------------------- the stand-in
export function standIn() {
    const pos = { x: 0, y: 0, z: 0 };
    return {
        state: 'playing', mode: 'foot', vehicle: null, hour: 14, realTime: 0, pos,
        input: { consume: () => false },
        ui: { setRadio() {} },
        rig: { mode: 0 },
        camera: { position: { x: 0, y: 2, z: 0 }, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } },
        world: {
            weather: { rain: 0, wet: 0, wind: 0.2 }, audioEnclosure: 0.3,
            plan: { district: () => 0, nearestRoad: () => ({ dist: 0 }), heightAt: () => 10 },
        },
        traffic: { agents: [], honks: [] },
        police: { units: [] },
        peds: null,
        playerPos() { return pos; },
    };
}
export function standInVehicle(game, kind) {
    const type = kind === 'bike' || kind === 'boat' ? kind : kind === 'plane' || kind === 'jet' ? 'plane' : 'car';
    const e = ENGINES[engineFor(type, kind)];
    const sp = SPEC[kind] || [e.idle, e.redline];
    const v = {
        type, kind, rpm: sp[0], load: 0, speed: 0, skidAmount: 0, groundedCount: 4, shiftTimer: 0, horn: false,
        turboWhine: 0, superWhine: 0, throttle: 0, onGround: type !== 'plane', scraping: 0,
        controls: { throttle: 0, steer: 0, brake: 0 },
        spec: { idle: sp[0], redline: sp[1] },
        T: { kind: kind === 'jet' ? 'jet' : 'light' },
        group: { position: game.pos }, vel: { x: 0, y: 0, z: 0 },
    };
    game.mode = 'drive'; game.vehicle = v;
    return v;
}

// ---------------------------------------------------------------------- scenes
const ramp = (t, t0, t1) => Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
// away from the city's murmur, so that a scene holds only what it is about
// (no birds either: a scene holds only what it is about)
const calm = (g, a) => { g.world.plan.district = () => 7; g.world.weather.wind = 0; g.world.audioEnclosure = 0.25; a.station = -1; a.life.birdT = 1e9; a.life.gullT = 1e9; };
const quietEngine = (g, a) => { calm(g, a); a.vehicle.engineMix = 0; };

// start, idle, a pull through the revs at full throttle, then off the throttle
function engineScene(kind) {
    return {
        title: `Engine: ${CAR_NAMES[kind]}: starter, idle, full throttle to the red line, lift off`, seconds: 6, setup: calm,
        frame(t, dt, g) {
            if (t >= 0.05 && !g.vehicle) standInVehicle(g, kind);
            const v = g.vehicle;
            if (!v) return;
            const idle = v.spec.idle, red = v.spec.redline;
            if (t < 2.2) { v.rpm = idle; v.load = 0; }
            else if (t < 4.6) { v.load = 1; v.rpm = idle + (red * 0.97 - idle) * Math.pow(ramp(t, 2.2, 4.6), 0.8); }
            else { v.load = 0; v.rpm = red * (0.97 - 0.5 * ramp(t, 4.6, 6)); }
            v.controls.throttle = v.load;
        },
    };
}
// two steady speeds, the second twice the first: for measuring the harmonics
function steadyScene(kind, rpm) {
    return {
        title: `Engine: ${CAR_NAMES[kind]} held at ${rpm} and ${rpm * 2} rpm, 70 % load`, seconds: 3.2, rpm, setup: calm,
        frame(t, dt, g) {
            if (!g.vehicle) { const v = standInVehicle(g, kind); v.speed = 3; return; }     // already running: no starter
            const v = g.vehicle;
            v.speed = 0; v.load = 0.7; v.controls.throttle = 0.7;
            v.rpm = t < 1.6 ? rpm : rpm * 2;
        },
    };
}
function radioScene(k) {
    return {
        title: `Radio: ${STATIONS[k].name}`, seconds: 6,
        setup(g, a) { quietEngine(g, a); a.station = k; a.radio.skipIntro = true; },
        frame(t, dt, g) { if (!g.vehicle) standInVehicle(g, 'saloon'); },
    };
}

export const SCENES = {
    engine_i4: engineScene('saloon'),
    engine_v8: engineScene('muscle'),
    engine_v12: engineScene('super'),
    steady_i4: steadyScene('saloon', 2500),
    steady_v8: steadyScene('muscle', 2500),
    steady_v12: steadyScene('super', 2500),
    steady_diesel: steadyScene('van', 1800),
    tyres_road: {
        title: 'Tyres on a dry road, 0 to 160 km/h (engine off)', seconds: 4, setup: quietEngine,
        frame(t, dt, g) { const v = g.vehicle || standInVehicle(g, 'saloon'); v.speed = 45 * ramp(t, 0.2, 3.8); },
    },
    tyres_squeal: {
        title: 'Tyres squealing: a slide that starts, wavers and stops', seconds: 4, setup: quietEngine,
        frame(t, dt, g) {
            const v = g.vehicle || standInVehicle(g, 'muscle');
            v.speed = 20;
            v.skidAmount = t > 0.8 && t < 3.0 ? 0.65 + 0.25 * Math.sin(t * 5.1) : 0;
        },
    },
    tyres_gravel: {
        title: 'Off the road: gravel under the tyres, then a slide', seconds: 3,
        setup(g, a) { quietEngine(g, a); g.world.plan.nearestRoad = () => null; },
        frame(t, dt, g) { const v = g.vehicle || standInVehicle(g, 'pickup'); v.speed = 14; v.skidAmount = t > 1.8 && t < 2.6 ? 0.6 : 0; },
    },
    wind: {
        title: 'Wind, 0 to 360 km/h (an aircraft, engine off)', seconds: 4, setup: quietEngine,
        frame(t, dt, g) { const v = g.vehicle || standInVehicle(g, 'plane'); v.onGround = false; v.speed = 100 * ramp(t, 0.2, 3.8); },
    },
    rain: {
        title: 'Rain, on foot in the hills', seconds: 4,
        setup(g, a) { calm(g, a); g.world.audioEnclosure = 0.1; },
        frame(t, dt, g) { g.world.weather.rain = ramp(t, 0, 0.3); g.world.weather.wet = 1; },
    },
    thunder: {
        title: 'Thunder: a strike 300 m away, then one 1.4 km away', seconds: 8,
        setup: calm,
        frame(t, dt, g, a) {
            if (t >= 0.2 && !this.a) { this.a = true; a.thunder(300); }
            if (t >= 0.7 && !this.b) { this.b = true; a.thunder(1400); }
        },
        reset() { this.a = false; this.b = false; },
    },
    city: {
        title: 'The city, on foot Downtown at midday: far cars, a horn, a siren', seconds: 8,
        setup(g, a) {
            for (let i = 0; i < 30; i++) g.traffic.agents.push({ x: 300 + i * 9, z: 250, v: 9, yaw: 0, kind: 'saloon' });
            g.world.audioEnclosure = 0.8;
            a.ambience.whooshT = 0.6; a.ambience.hornT = 2.2; a.ambience.sirenT = 1.2;
        },
        frame() {},
    },
    impacts: {
        title: 'Crashes: a tap, a hard knock, a heavy crash with glass; then a lamp post and a soft bump', seconds: 5.5,
        setup: calm,
        frame(t, dt, g, a) {
            const at = [[0.2, () => a.impact(5, true)], [1.2, () => a.impact(11, true)], [2.3, () => a.impact(24, true)], [4.2, () => a.knock(120)], [4.9, () => a.thud()]];
            this.n = this.n || 0;
            while (this.n < at.length && t >= at[this.n][0]) { at[this.n][1](); this.n++; }
        },
        reset() { this.n = 0; },
    },
    horn: {
        title: 'The horn held for a second, then a passing car hoots', seconds: 2.5, setup: quietEngine,
        frame(t, dt, g, a) {
            const v = g.vehicle || standInVehicle(g, 'saloon');
            v.horn = t > 0.4 && t < 1.4;
            if (t >= 1.8 && !this.done) { this.done = true; a.toot(0.9, 0.4); }
        },
        reset() { this.done = false; },
    },
    siren: {
        title: 'A police siren: wail from 80 m, then yelp from 30 m', seconds: 7,
        setup(g, a) {
            calm(g, a);
            g.police.units.push({ car: { siren: true, group: { position: { x: 0, y: 0, z: 80 } }, vel: { x: 0, y: 0, z: 0 } } });
        },
        frame(t, dt, g) { g.police.units[0].car.group.position.z = t < 5 ? 80 : 30; },
    },
    passby: {
        title: 'A car drives past from left to right at 63 km/h, six metres away', seconds: 6, stereo: true,
        setup(g, a) { calm(g, a); g.traffic.agents.push({ x: -52, z: 6, v: 17.5, yaw: Math.PI / 2, kind: 'muscle' }); },
        frame(t, dt, g) { g.traffic.agents[0].x = -52 + 17.5 * t; },
    },
    cabin: {
        title: 'In the car: door, starter muted, the indicator relay; then the race beeps, cash, the police alert, a click, the fanfare', seconds: 7.5, setup: quietEngine,
        frame(t, dt, g, a) {
            if (t >= 0.05 && !g.vehicle) standInVehicle(g, 'saloon');
            const v = g.vehicle;
            if (!v) return;
            v.speed = t < 3.2 ? 8 : 0; v.controls.steer = t > 0.4 && t < 2.6 ? 0.9 : 0;
            const at = [[3.5, () => a.beep(0)], [3.9, () => a.beep(2)], [4.4, () => a.beep(1)], [5.2, () => a.cash()], [5.7, () => a.alert()], [6.4, () => a.beep(3)], [6.7, () => a.click()], [6.9, () => a.fanfare()]];
            this.n = this.n || 0;
            while (this.n < at.length && t >= at[this.n][0]) { at[this.n][1](); this.n++; }
        },
        reset() { this.n = 0; },
    },
    jet: {
        title: 'A jet: idle to full power with the afterburner', seconds: 4, setup: calm,
        frame(t, dt, g) { const v = g.vehicle || standInVehicle(g, 'jet'); v.onGround = false; v.speed = 60; v.throttle = 0.15 + 0.85 * ramp(t, 0.5, 2.8); },
    },
    radio_neon: radioScene(0),
    radio_lounge: radioScene(1),
    radio_rust: radioScene(2),
    // ---- places (spatial.js, spaces.js)
    siren_pass: {
        title: 'A police car with its siren on drives past at 90 km/h, eight metres in front', seconds: 8, stereo: true,
        setup(g, a) { calm(g, a); g.police.units.push({ car: { siren: true, group: { position: { x: -100, y: 0, z: -8 } }, vel: { x: 25, y: 0, z: 0 } } }); },
        frame(t, dt, g) { g.police.units[0].car.group.position.x = -100 + 25 * t; },
    },
    gun_wall: {
        title: 'A pistol fired 40 m away in the open, then the same shot with a building in the way', seconds: 4.5,
        setup(g, a) { calm(g, a); a.ambience.bedMix = 0; g.world.colliders = boxWorld([{ x: 14, z: -14, hx: 6, hz: 6, y0: 0, y1: 25 }]); this.gun = new GunAudio(a); },
        frame(t, dt, g) {
            if (t >= 0.3 && !this.a) { this.a = true; this.gun.at({ x: -28, y: 1.4, z: -28 }).shot('pistol'); }
            if (t >= 2.3 && !this.b) { this.b = true; this.gun.at({ x: 28, y: 1.4, z: -28 }).shot('pistol'); }
        },
        reset() { this.a = false; this.b = false; },
    },
    indoor: {
        title: 'A hand clap outdoors in open country, then the same in a room of 300 cubic metres with hard walls', seconds: 7,
        setup(g, a) { calm(g, a); g.world.audioEnclosure = 0.05; },
        frame(t, dt, g, a) {
            const clap = () => { a.burst(0.5, 1800, 0.035, 'bandpass', 0.6, a.sfx); a.burst(0.25, 4000, 0.012, 'highpass', 0.7, a.sfx); };
            if (t >= 1.0 && !this.a) { this.a = true; clap(); }
            if (t >= 2.6 && !this.b) { this.b = true; a.setSpace({ kind: 'indoor', volume: 300, soft: 0.3 }); }
            if (t >= 4.2 && !this.c) { this.c = true; clap(); }
        },
        reset() { this.a = false; this.b = false; this.c = false; },
    },
    walls: {
        title: 'On foot Downtown, then indoors: the city through the walls', seconds: 7,
        setup(g, a) { g.world.audioEnclosure = 0.8; g.world.weather.wind = 0; a.station = -1; a.life.birdT = 1e9; a.ambience.whooshT = 99; a.ambience.hornT = 99; a.ambience.sirenT = 99; },
        frame(t, dt, g, a) { if (t >= 3.2 && !this.a) { this.a = true; a.setSpace({ kind: 'indoor', volume: 200, soft: 0.6 }); } },
        reset() { this.a = false; },
    },
    radio_dj: {
        title: 'Radio: switching to Neon Daydream FM in the car, and its jingle', seconds: 4.5,
        setup(g, a) { quietEngine(g, a); a.station = -1; a.radio.announceOffline = true; },
        frame(t, dt, g, a) { if (!g.vehicle) standInVehicle(g, 'saloon'); if (t >= 0.3) a.station = 0; },
    },
    radio_nearby: {
        title: 'Radio: on foot beside a car waiting at the lights; at 3 s its driver puts Pier Lounge on', seconds: 6, loops: true,
        setup(g, a) { calm(g, a); g.traffic.agents.push({ x: 4, z: -3, v: 0, yaw: 0, kind: 'saloon', nhRadio: -1 }); },
        frame(t, dt, g) { g.traffic.agents[0].nhRadio = t >= 3 ? 1 : -1; },
    },
};

// The scenes of the sound-effects accuracy test (web/test/sfx_accuracy.mjs), in a file of their own.
export const SFX_SCENES = makeSfxScenes({ standInVehicle, calm, ramp, quietEngine, GunAudio, SHOT_KINDS });

// Scenes that web/test/stations.mjs asks for by name (not in the sound test's own list, so
// web/test/audio.mjs does not render them): a minute of every station from the first bar of
// one of its songs (song n), and a minute of the menu and the play themes.
function stationScene(k, song) {
    return {
        title: `Station ${STATIONS[k].name}, song ${song}, a minute from the first bar`, seconds: 60, fps: 30,
        setup(g, a) { quietEngine(g, a); a.station = k; a.radio.band.force = song; },
        frame(t, dt, g) { if (!g.vehicle) standInVehicle(g, 'saloon'); },
        reset() { },
    };
}
function themeScene(cue, force) {
    return {
        title: `The ${cue} theme, a minute`, seconds: 60, fps: 30,
        setup(g, a) { calm(g, a); g.state = cue === 'menu' ? 'title' : 'playing'; if (cue === 'play') a.score.force(force); },
        frame() { },
    };
}
export const EXTRA_SCENES = {};
STATIONS.forEach((st, k) => { if (st.mine || st.link) return; EXTRA_SCENES[`station_${k}_0`] = stationScene(k, 0); if (st.song) EXTRA_SCENES[`station_${k}_1`] = stationScene(k, 1); });
EXTRA_SCENES.theme_menu = themeScene('menu');
EXTRA_SCENES.theme_play = themeScene('play', 1);
EXTRA_SCENES.theme_play_low = themeScene('play', 0.45);
Object.assign(EXTRA_SCENES, r11Scenes({ standIn, standInVehicle }));      // (round 11, sound)
Object.assign(EXTRA_SCENES, r30Scenes({ standIn, standInVehicle }));      // (round 30, sound)

// A stand-in for the city's colliders: boxes, and the ray test the spatial pool asks.
function boxWorld(boxes) {
    return {
        query() { return []; },
        raycast(ax, ay, az, bx, by, bz, minH = 0) {
            let best = 1;
            const dx = bx - ax, dz = bz - az;
            for (const b of boxes) {
                if (b.y1 - b.y0 < minH) continue;
                let t0 = 0, t1 = 1;
                for (const [o, d, lo, hi] of [[ax, dx, b.x - b.hx, b.x + b.hx], [az, dz, b.z - b.hz, b.z + b.hz]]) {
                    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t0 = 2; break; } continue; }
                    let u = (lo - o) / d, w = (hi - o) / d;
                    if (u > w) [u, w] = [w, u];
                    t0 = Math.max(t0, u); t1 = Math.min(t1, w);
                }
                if (t0 <= t1 && t0 < best) { const y = ay + (by - ay) * t0; if (y >= b.y0 - 0.2 && y <= b.y1 + 0.2) best = t0; }
            }
            return best;
        },
    };
}

// Render a scene to samples with the game's own audio graph. Resolves with
// { sampleRate, channels: [left, right], engine: 'worklet' | 'script' | 'none' }.
export async function renderScene(name, opts = {}) {
    const sc = SCENES[name] || SFX_SCENES[name] || EXTRA_SCENES[name];
    if (!sc) throw new Error(`no scene called ${name}`);
    renderScene.cost = null;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const sr = opts.sampleRate || 44100;
    const ctx = new OAC(2, Math.ceil(sr * sc.seconds), sr);
    EngineSynth.noWorklet = !!opts.noWorklet;
    const audio = new GameAudio({ volume: 0.8, music: 0.5 });
    audio.init(ctx);
    EngineSynth.noWorklet = false;
    if (opts.adaptive === false) audio.adaptiveTc = false;      // (the time constants as they were before: web/test/audio_glitch.mjs)
    await audio.ready;
    if (opts.profile) {
        // script time of every step of the radio's sequencer (web/test/stations.mjs reports it)
        const R = audio.radio, f = R.playStep.bind(R), c = renderScene.cost = { n: 0, ms: 0, max: 0, slow: 0 };
        R.playStep = (...a) => { const t0 = performance.now(); f(...a); const d = performance.now() - t0; c.n++; c.ms += d; if (d > 2) c.slow++; if (d > c.max) c.max = d; };
    }
    audio.t = 0;
    audio.setMuted(false);
    const game = standIn();
    if (sc.reset) sc.reset();
    if (sc.loops) await audio.radio.makeLoops();
    if (sc.setup) sc.setup(game, audio);
    const dt = 1 / (opts.fps || sc.fps || 60);          // (the game's frames a second: a slow machine's 17 for the tests)
    for (let k = 0; k * dt < sc.seconds; k++) {
        const t = k * dt;
        audio.t = t; game.realTime = t;
        sc.frame.call(sc, t, dt, game, audio);
        audio.update(dt, game);
    }
    await audio.vehicle.engine.sync();
    renderScene.last = audio;          // (for a test that wants to look inside: its counters, its voices)
    const buf = await ctx.startRendering();
    return { sampleRate: sr, channels: [buf.getChannelData(0), buf.getChannelData(1)], engine: audio.vehicle.engine.mode, stereo: !!sc.stereo, info: sc.info ? sc.info.call(sc, audio, game) : null };
}

function wavBlob(channels, sampleRate) {
    const nc = channels.length, n = channels[0].length;
    const view = new DataView(new ArrayBuffer(44 + n * nc * 2));
    const text = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    text(0, 'RIFF'); view.setUint32(4, 36 + n * nc * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, nc, true); view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * nc * 2, true); view.setUint16(32, nc * 2, true); view.setUint16(34, 16, true);
    text(36, 'data'); view.setUint32(40, n * nc * 2, true);
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { view.setInt16(o, Math.round(Math.max(-1, Math.min(1, channels[c][i])) * 32767), true); o += 2; }
    return new Blob([view], { type: 'audio/wav' });
}

// For the test: a scene as base64 of its 32-bit float samples.
async function renderBase64(name, opts) {
    const r = await renderScene(name, opts);
    const enc = (f) => {
        const b = new Uint8Array(f.buffer, f.byteOffset, f.byteLength);
        let s = '';
        for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        return btoa(s);
    };
    const sc = SCENES[name] || SFX_SCENES[name] || EXTRA_SCENES[name];
    return { sampleRate: r.sampleRate, engine: r.engine, stereo: r.stereo, info: r.info, seconds: sc.seconds, title: sc.title, rpm: sc.rpm || 0, left: enc(r.channels[0]), right: enc(r.channels[1]), cost: renderScene.cost || null };
}

// ---------------------------------------------------------------------- the screen
export class SoundTest {
    // getAudio: returns the game's GameAudio (created on first use).
    constructor(ui, settings, getAudio) {
        this.ui = ui; this.settings = settings; this.getAudio = getAudio;
        this.open = false;
        this.game = standIn();
        this.kind = 'muscle';
        this.v = { on: false, rpm: 0, load: 0, speed: 0, skid: 0, horn: false, siren: 0, pass: false, passX: 0, radio: -1 };
        this.build();
        ui.screens.push('soundtest');
        ui.soundRows = (form, row) => {
            const b = document.createElement('button');
            b.type = 'button'; b.id = 'btn-soundtest'; b.className = 'btn stbutton'; b.textContent = 'Open the sound test';
            b.addEventListener('click', () => this.show());
            row('Sounds', b);
        };
        ui.buildSettings();
        // for web/test/stations.mjs: the stations, and a rendered station's sections
        window.__NH_stations = STATIONS.map((s) => ({ name: s.name, label: s.label, genre: s.genre || s.style, bpm: s.bpm, song: !!s.song, mine: !!s.mine, dj: s.dj.length, titles: (s.titles || []).length }));
        window.__NH_stations_info = (k, song) => {
            const A = renderScene.last, st = STATIONS[k];
            if (!st.song) return { title: st.titles[0], sections: [] };
            const S = A.radio.band.song(st, song), sections = [];
            S.bars.forEach((B) => { if (B.b === 0) sections.push({ kind: B.kind, start: B.idx, bars: B.nb }); });
            return { title: S.title, sections };
        };
        window.__NH_audio = { scenes: Object.keys(SCENES), sfxScenes: Object.keys(SFX_SCENES), extra: Object.keys(EXTRA_SCENES), render: renderBase64, last: () => renderScene.last };
        window.__NH_soundtest = this;
    }

    build() {
        const st = document.createElement('style');
        // (its buttons, sliders and lists take the shared look of style.css: .btn, .stgrid)
        void st;
        const el = this.el = document.createElement('div');
        el.id = 'soundtest'; el.className = 'screen panel hidden';
        const box = document.createElement('div'); box.className = 'panelbox withfoot';
        const h = document.createElement('h2'); h.textContent = 'Sound test';
        const note = document.createElement('div'); note.className = 'note';
        note.textContent = 'Every sound is made by the game as it plays: nothing is recorded. Try them here; the volume is the game\'s sound volume.';
        const grid = this.grid = document.createElement('div'); grid.className = 'stgrid';
        box.appendChild(h); box.appendChild(note); box.appendChild(grid);
        const foot = document.createElement('div'); foot.className = 'menu row sticky';
        const back = document.createElement('button'); back.textContent = 'Back';
        back.addEventListener('click', () => {
            this.hide(); this.ui.pop();
            // opened on its own (#soundtest): Back goes to the game
            if (this.standalone) { window.location.hash = ''; window.location.reload(); }
        });
        el.addEventListener('click', () => { if (this.audio) this.audio.resume(); });
        foot.appendChild(back); box.appendChild(foot); el.appendChild(box);
        document.getElementById('app').appendChild(el);

        const row = (label, node) => { const l = document.createElement('label'); l.textContent = label; grid.appendChild(l); grid.appendChild(node); };
        const btns = (list) => {
            const d = document.createElement('div'); d.className = 'btns';
            for (const [text, fn, id] of list) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; if (id) b.id = id; b.addEventListener('click', () => fn(b)); d.appendChild(b); }
            return d;
        };
        const slider = (key, max, step = 0.01) => {
            const s = document.createElement('input'); s.type = 'range'; s.min = 0; s.max = max; s.step = step; s.value = 0;
            s.addEventListener('input', () => { this.v[key] = Number(s.value); });
            return s;
        };
        const toggle = (b, key, a, z) => { this.v[key] = this.v[key] === a ? z : a; b.classList.toggle('on', this.v[key] === a); };
        const A = () => this.audio;
        const sel = document.createElement('select');
        for (const k of Object.keys(CAR_NAMES)) { const o = document.createElement('option'); o.value = k; o.textContent = CAR_NAMES[k]; sel.appendChild(o); }
        sel.value = this.kind;
        sel.addEventListener('change', () => { this.kind = sel.value; if (this.v.on) { this.game.vehicle = null; this.game.mode = 'foot'; this.restart = true; } });
        row('Vehicle', sel);
        row('Engine', btns([['Start / stop', (b) => { toggle(b, 'on', true, false); }, 'st-engine']]));
        row('Revs', slider('rpm', 1));
        row('Throttle', slider('load', 1));
        row('Speed', slider('speed', 70, 0.5));
        row('Tyre slip', slider('skid', 1));
        row('Ground', btns([['Road', () => { this.game.world.plan.nearestRoad = () => ({ dist: 0 }); this.game.world.weather.wet = 0; }], ['Wet road', () => { this.game.world.plan.nearestRoad = () => ({ dist: 0 }); this.game.world.weather.wet = 1; }], ['Gravel', () => { this.game.world.plan.nearestRoad = () => null; }]]));
        row('Car', btns([['Horn', (b) => toggle(b, 'horn', true, false)], ['Indicator', (b) => { this.ind = !this.ind; b.classList.toggle('on', this.ind); }], ['Door', () => A().shots.door(A().now(), true)],
            ['Scrape', (b) => { this.scrape = !this.scrape; b.classList.toggle('on', this.scrape); }]]));
        row('Crashes', btns([['Tap', () => A().impact(5, true), 'st-tap'], ['Knock', () => A().impact(11, true)], ['Heavy, with glass', () => A().impact(24, true)], ['Lamp post', () => A().knock(120)], ['Soft bump', () => A().thud()]]));
        row('Street', btns([['Siren: wail', (b) => toggle(b, 'siren', 1, 0)], ['Siren: yelp', (b) => toggle(b, 'siren', 2, 0)], ['Car going by', (b) => toggle(b, 'pass', true, false)], ['City', (b) => { this.city = !this.city; b.classList.toggle('on', this.city); }]]));
        const rain = document.createElement('input'); rain.type = 'range'; rain.min = 0; rain.max = 1; rain.step = 0.01; rain.value = 0;
        rain.addEventListener('input', () => { this.game.world.weather.rain = Number(rain.value); });
        row('Rain', rain);
        row('Thunder', btns([['Close', () => A().thunder(250)], ['Far', () => A().thunder(1500)]]));
        row('Game', btns([['Beep', () => A().beep(0)], ['Checkpoint', () => A().beep(2)], ['Go', () => A().beep(1)], ['Not allowed', () => A().beep(3)], ['Cash', () => A().cash()], ['Police alert', () => A().alert()], ['Fanfare', () => A().fanfare()], ['Click', () => A().click()]]));
        row('Radio', btns([['Off', () => { this.v.radio = -1; }], ...STATIONS.filter((s) => !s.mine && !s.link).map((s, i) => [s.name, () => { this.v.radio = i; }])]));
        // the score (audio/music.js) held at a level: a mission's bed, a chase at two and at five stars
        row('Score', btns([['Off', () => A().score.force(null)], ['Mission', () => A().score.force(0.24)], ['Chase, 2 stars', () => A().score.force(0.6)], ['Chase, 5 stars', () => A().score.force(1)]]));
        row('Voices', btns([['A townsperson', () => A().speech.say('Hey, watch where you are going!', { kind: 'ped', who: 'test-ped', female: false })], ['The police', () => A().speech.say('Police! Hands where I can see them!', { kind: 'police', who: 'cop', name: 'Police' })], ['A story line', () => A().speech.say('We go at dawn. Bring the car round the back.', { kind: 'story', who: 'odile', female: true })]]));
        // the same scenes the test measures, as files
        const scene = document.createElement('select'); scene.id = 'st-scene';
        for (const k of Object.keys(SCENES)) { const o = document.createElement('option'); o.value = k; o.textContent = SCENES[k].title; scene.appendChild(o); }
        const save = btns([['Save as WAV', async (b) => {
            b.disabled = true;
            try {
                const r = await renderScene(scene.value);
                const a = document.createElement('a');
                a.href = URL.createObjectURL(wavBlob(r.stereo ? r.channels : [r.channels[0]], r.sampleRate));
                a.download = `sbs_${scene.value}.wav`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            } finally { b.disabled = false; }
        }, 'st-save']]);
        const wrap = document.createElement('div'); wrap.style.display = 'flex'; wrap.style.gap = '8px'; wrap.style.flexWrap = 'wrap';
        wrap.appendChild(scene); wrap.appendChild(save);
        row('To a file', wrap);
    }

    show() {
        const audio = this.audio = this.getAudio();
        audio.resume();
        if (!audio.ok) return;
        this.ui.push('soundtest');
        this.open = true;
        this.wasMuted = audio.muted;
        this.wasStation = audio.station;      // (the station tried here is not the game's)
        audio.testing = this.game;
        audio.radioAnywhere = true;
        audio.setMuted(false);
        this.last = performance.now();
        const loop = () => {
            if (!this.open) return;
            if (this.el.classList.contains('hidden')) { this.hide(); return; }      // closed with Esc
            requestAnimationFrame(loop);
            const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
            this.last = now;
            this.frame(dt);
        };
        requestAnimationFrame(loop);
    }

    hide() {
        if (!this.open) return;
        this.open = false;
        const audio = this.audio;
        this.game.state = 'title';
        audio.update(0.016, this.game);       // everything down
        this.game.state = 'playing';
        audio.testing = null;
        audio.radioAnywhere = false;
        audio.station = this.wasStation; audio.radioText = '';
        if (audio.score) audio.score.force(null);
        audio.setMuted(this.wasMuted);
    }

    frame(dt) {
        const g = this.game, s = this.v, audio = this.audio;
        g.realTime += dt;
        if (s.on && !g.vehicle && !this.restart) standInVehicle(g, this.kind);
        if (!s.on && g.vehicle) { g.vehicle = null; g.mode = 'foot'; }
        this.restart = false;
        const v = g.vehicle;
        if (v) {
            v.rpm = v.spec.idle + (v.spec.redline - v.spec.idle) * s.rpm;
            v.load = s.load; v.controls.throttle = s.load; v.throttle = s.load;
            v.speed = s.speed; v.skidAmount = s.skid; v.horn = s.horn;
            v.onGround = v.kind !== 'jet' && v.kind !== 'plane';
            v.controls.steer = this.ind ? 1 : 0;
            if (this.ind) v.speed = Math.max(3, Math.min(15, s.speed));
            v.scraping = this.scrape ? 9 : 0;
        }
        g.world.plan.district = () => (this.city ? 0 : 7);
        g.world.audioEnclosure = this.city ? 0.8 : 0.15;
        g.police.units.length = 0;
        if (s.siren) g.police.units.push(this.cop || (this.cop = { car: { siren: true, group: { position: { x: 0, y: 0, z: 80 } }, vel: { x: 0, y: 0, z: 0 } } }));
        if (this.cop) this.cop.car.group.position.z = s.siren === 2 ? 30 : 80;
        g.traffic.agents.length = 0;
        if (s.pass) {
            s.passX = s.passX > 70 ? -70 : s.passX + 17.5 * dt;
            g.traffic.agents.push(this.agent || (this.agent = { x: 0, z: 6, v: 17.5, yaw: Math.PI / 2, kind: 'muscle' }));
            this.agent.x = s.passX;
        }
        audio.station = s.radio;
        audio.update(dt, g);
    }
}
