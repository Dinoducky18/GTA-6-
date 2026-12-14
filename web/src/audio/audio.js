// All sound is synthesized with WebAudio: no audio files. Engines follow rpm and load,
// tyres squeal with slip, wind rises with speed, rain and thunder follow the weather,
// the city hums, crashes thump, horns and sirens sound, and nine radio stations play
// music made up by a little sequencer as you drive.
//
// This file is the mixing desk: the context, the buses, the reverb, the limiter, the
// volume, and the per-frame update that hands the game's state to the parts.
//   dsp.js       the engine as firing pulses, and buffers computed at start-up
//   engine.js    that engine as an AudioWorklet (ScriptProcessor where there is none)
//   vehicle.js   the player's vehicle: engine, turbo, jet, tyres and road, wind, horn
//   ambience.js  rain, thunder, the city, the sea, sirens, traffic going by
//   oneshots.js  crashes, knocks, doors, the indicator, menu and race sounds
//   radio.js     the nine stations (songs.js makes the pop and hip-hop ones), the DJ, other cars' radios
//   spatial.js   sounds with a place: a pool of voices with HRTF panning, distance, air,
//                Doppler, buildings in the way, and a budget
//   spaces.js    the reverb of the place (city canyon, suburb, country, underpass, rooms)
//                and what gets through a car's windows or a building's walls
//   life.js      footsteps, people's voices, birds, animals
//   music.js     the score: the menu theme, and the music that rises with the wanted level
//   speech.js    spoken lines (townsfolk, police, missions, the story, the DJs) with the
//                browser's speech synthesis, queued one at a time
// Rules that keep it from sounding like a synthesizer: nothing is a bare oscillator
// where the real thing is noise or impulses; every parameter is smoothed
// (setTargetAtTime), never stepped; everything that lasts has slow random movement that
// runs in the audio graph, not in the frame loop; the world's sounds share one reverb
// whose character follows the place; whatever happens somewhere is heard from there.
//
// Buses: world sounds -> outside (muffled in a car or a building) -> sfx -> master, and
// sfx -> send -> reverb; the player's vehicle -> veh (the cabin's colour) -> sfx; dry:
// close sounds without reverb; music: the radio; ui: menus.

import { makeNoise } from './dsp.js';
import { VehicleSound } from './vehicle.js';
import { Ambience } from './ambience.js';
import { OneShots } from './oneshots.js';
import { Radio, STATIONS } from './radio.js';
import { Spatial } from './spatial.js';
import { Spaces } from './spaces.js';
import { Life } from './life.js';
import { Score } from './music.js';
import { Speech } from './speech.js';
import { Crowd } from './crowd.js';
import { StoreSound } from './stores.js';

// The compressor adds its own make-up gain (about 0.6 of the reduction it would apply at
// full scale); this takes it out again so that the limiter only ever turns things down.
const COMP = { threshold: -8, knee: 6, ratio: 12, attack: 0.003, release: 0.15 };
const MAKEUP_DB = 0.6 * (-COMP.threshold) * (1 - 1 / COMP.ratio);      // a first guess; calibrate() measures it

export class GameAudio {
    constructor(settings) {
        this.settings = settings;
        this.ctx = null;
        this.ok = false;
        this.muted = true;
        this.station = 0;     // -1 off
        this.nextBeat = 0;
        this.beat = 0;
        this.sirenPhase = 0;
        this.offline = false;     // true when rendering to a file (the sound test)
        this.t = 0;               // the time new events are scheduled at
        this.testing = null;      // the sound test's stand-in game, while it is open
        this.radioAnywhere = false;   // the sound test plays the radio without a car
        this.jobs = [];
        this.ready = Promise.resolve();
        this.radioText = '';
        this.seed = 1;
        this.tcMin = 0;           // the shortest time constant set() uses (half a frame)
        this.duckK = 0; this.duckT = 0; this.duckSet = 1;      // a near explosion lowers the engine and the radio for a moment (duck())
        this.strain = 0;          // (round 18) 0 fine, 1 or 2: the audio thread is falling behind (fewer voices, no HRTF)
        this.strainT = 0; this.strainClean = 0; this.underruns = 0;
        this.timeScale = 1; this.pitchK = 1; this.talkDuck = 1; this.fxLevel = 1; this.ambLevel = 1;     // (round 11: setTimeScale, the faders)
    }

    resume() {
        try {
            if (!this.ctx) this.init();
            if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
        } catch (e) { this.ok = false; }
    }

    // offlineCtx: an OfflineAudioContext to render into instead of the loudspeakers.
    init(offlineCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!offlineCtx && !AC) return;
        // (round 18) the output buffer: the browser's default ("interactive", about 10 ms on Windows)
        // leaves the audio thread no room at all when the processor is busy, and every late block is
        // a crackle or a gap. "Stable" (the default) asks for about 60 ms, "Extra stable" for the
        // browser's playback size; "Low latency" is the old way. Settings, Sound, Sound buffer.
        const LAT = { low: 'interactive', stable: 0.06, extra: 'playback' };
        this.latencyHint = LAT[this.settings && this.settings.audioBuffer] ?? LAT.stable;
        let ctx = offlineCtx;
        if (!ctx) { try { ctx = new AC({ latencyHint: this.latencyHint }); } catch (e) { ctx = new AC(); this.latencyHint = 'default'; } }
        this.ctx = ctx;
        this.offline = !!offlineCtx;
        this.seed = this.offline ? 20241121 : ((Date.now() ^ 0x9e3779b9) >>> 0) || 1;
        this.countNodes(ctx);
        this.miniEd = typeof window !== 'undefined' && window.__NH_EDITION === 'mini';      // (round 29)
        this.master = ctx.createGain();
        this.master.gain.value = 0;
        // the end of the chain: a limiter, then a soft clip that cannot pass full scale
        this.comp = ctx.createDynamicsCompressor();
        this.comp.threshold.value = COMP.threshold; this.comp.knee.value = COMP.knee; this.comp.ratio.value = COMP.ratio;
        this.comp.attack.value = COMP.attack; this.comp.release.value = COMP.release;
        this.trim = ctx.createGain(); this.trim.gain.value = Math.pow(10, -MAKEUP_DB / 20);
        this.clip = ctx.createWaveShaper(); this.clip.curve = softClipCurve();
        // (first a DC blocker: an offset or a drift far below hearing only eats headroom)
        this.dcBlock = ctx.createBiquadFilter(); this.dcBlock.type = 'highpass'; this.dcBlock.frequency.value = 12; this.dcBlock.Q.value = 0.5;
        // (round 11) the slow-motion hook (setTimeScale, setMasterLowpass): a low-pass on everything
        this.cineLP = ctx.createBiquadFilter(); this.cineLP.type = 'lowpass'; this.cineLP.frequency.value = 22000; this.cineLP.Q.value = 0.5;
        this.master.connect(this.cineLP).connect(this.dcBlock).connect(this.comp).connect(this.trim).connect(this.clip).connect(ctx.destination);
        // (round 11) the faders: effects (everything that happens: engines, guns, crashes, people,
        // sirens) and ambience (the beds of the place: city, sea, rain, insects, the crowd's murmur);
        // music and dialogue have theirs (music below, the voices in speech.js)
        this.fxVol = ctx.createGain(); this.fxVol.connect(this.master);
        this.ambVol = ctx.createGain(); this.ambVol.connect(this.master);
        this.sfx = ctx.createGain(); this.sfx.connect(this.fxVol);           // goes to the reverb too
        this.outside = ctx.createGain();                                      // the world, muffled in a car or a building (spaces.js)
        this.ambient = ctx.createGain();                                      // the place's beds, muffled the same way, to the ambience fader
        this.veh = ctx.createGain();                                          // the player's vehicle, coloured by its cabin (spaces.js)
        this.dry = ctx.createGain(); this.dry.connect(this.fxVol);           // close sounds without reverb
        this.music = ctx.createGain(); this.music.connect(this.master);
        this.ui = ctx.createGain(); this.ui.gain.value = 0; this.ui.connect(this.comp);   // menus: heard while the world is muted
        // noise buffers
        this.noiseBuf = this.buffer([makeNoise(ctx.sampleRate, 2, 'white', 11)]);
        this.brownBuf = this.buffer([makeNoise(ctx.sampleRate, 2.6, 'brown', 12)]);
        this.pinkBuf = this.buffer([makeNoise(ctx.sampleRate, 3.1, 'pink', 13)]);
        // the reverb: its impulse response follows the place (spaces.js)
        this.send = ctx.createGain(); this.send.gain.value = 0.08;
        this.verbOut = ctx.createGain(); this.verbOut.gain.value = 0.9;
        this.fxVol.connect(this.send); this.ambVol.connect(this.send);
        this.verbOut.connect(this.master);
        this.spaces = new Spaces(this);
        this.space = new Spatial(this, this.settings.quality);
        this.shots = new OneShots(this);
        this.withBus(this.veh, () => { this.vehicle = new VehicleSound(this); });
        this.withBus(this.ambient, () => { this.ambience = new Ambience(this); this.crowd = new Crowd(this); });
        this.withBus(this.outside, () => { this.life = new Life(this); });
        this.radio = new Radio(this);
        this.score = new Score(this);
        this.speech = new Speech(this);
        this.stores = new StoreSound(this);       // (round 30: shops' fridges and strip lights, the door chime)
        // names from before the rebuild, kept for anything that reaches in
        this.eng = this.vehicle; this.horn = this.vehicle.hornGain.gain; this.sirenG = this.ambience.sirens[0].gain;
        this.ok = true;
        this.setVolume(this.settings.volume, this.settings.music);
        this.ready = Promise.all([this.vehicle.engine.ready, this.runJobs(), this.calibrate()]);
    }

    // Build something whose sounds go to another bus than sfx (the helpers noiseChannel,
    // burst and tone send to this.sfx unless told otherwise).
    withBus(bus, fn) {
        const was = this.sfx;
        this.sfx = bus;
        try { return fn(); } finally { this.sfx = was; }
    }

    // Count the nodes made, and the short-lived sources playing (for the node budget:
    // web/test/audio.mjs and the busy-drive measurement read audio.stats).
    countNodes(ctx) {
        const st = this.stats = { created: 0, byType: {}, started: 0, ended: 0, peakPlaying: 0 };
        for (const name of ['createGain', 'createBiquadFilter', 'createOscillator', 'createBufferSource', 'createConvolver', 'createPanner', 'createStereoPanner',
            'createWaveShaper', 'createDynamicsCompressor', 'createDelay', 'createConstantSource', 'createScriptProcessor']) {
            const f = ctx[name];
            if (typeof f !== 'function') continue;
            ctx[name] = function (...a) { st.created++; st.byType[name] = (st.byType[name] || 0) + 1; return f.apply(this, a); };
        }
    }
    // A short-lived source: when it ends, the end of its chain (tail) is disconnected, so
    // that nothing it made stays in the graph; if it plays through a voice of the spatial
    // pool, that voice knows how long it is busy.
    track(src, tail, dest, end) {
        const st = this.stats;
        st.started++;
        if (st.started - st.ended > st.peakPlaying) st.peakPlaying = st.started - st.ended;
        const v = dest && dest.nhVoice;
        if (v) { this.space.hold(v, tail, end); st.placed = (st.placed || 0) + 1; }
        src.onended = () => {
            st.ended++;
            if (v) st.placed--;
            try { tail.disconnect(); } catch (e) { /* already */ }
            if (v) this.space.drop(v, tail);
        };
    }
    get playing() { return this.stats ? this.stats.started - this.stats.ended : 0; }
    // (round 18) the short-lived sources of things that happen at a place (the radio's notes, scheduled ahead, are not counted)
    get placedPlaying() { return this.stats ? this.stats.placed || 0 : 0; }

    // ------------------------------------------------------------------ places
    // A sound that happens at a place: audio.at(x, y, z) or audio.at(vector), then one of
    // the handle's sounds (burst, tone, impact, knock, thud, glass, toot, explosion, sparks,
    // shout, footstep). Use the handle at once (it is reused).
    at(x, y, z) {
        const h = this.here || (this.here = new Here(this));
        if (typeof x === 'object' && x) { h.x = x.x; h.y = x.y || 0; h.z = x.z; } else { h.x = x; h.y = y || 0; h.z = z; }
        return h;
    }
    // From the interiors: { kind: 'indoor', volume (cubic metres), soft (0..1) }, or null
    // for outdoors again.
    // (round 30) with use (what the room is: 'shop', 'restaurant' ...) and id (the building), a shop's own sound
    setSpace(space) { if (this.ok) { this.spaces.set(space); this.stores.set(space); } }
    // From the animals: a call at a place (dog, bird, gull, cat, cow, crow, owl).
    animal(kind, x, y, z) { if (this.ok) this.life.animal(kind, x, y, z); }
    // From people: a voice at a place (scream, shout, hey).
    voice(kind, x, y, z) { if (this.ok) this.life.voice(kind, x, y, z); }

    // Measure the compressor's make-up gain with a quiet tone (browsers agree on the
    // formula, but measuring is surer than assuming) and set the trim to undo it.
    async calibrate() {
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!OAC) return;
        try {
            const n = 8192, c = new OAC(1, n, this.ctx.sampleRate);
            const b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
            for (let i = 0; i < n; i++) d[i] = 0.01 * Math.sin(i * 0.3);
            const src = c.createBufferSource(); src.buffer = b;
            const comp = c.createDynamicsCompressor();
            comp.threshold.value = COMP.threshold; comp.knee.value = COMP.knee; comp.ratio.value = COMP.ratio;
            comp.attack.value = COMP.attack; comp.release.value = COMP.release;
            src.connect(comp).connect(c.destination); src.start();
            const out = (await c.startRendering()).getChannelData(0);
            let s = 0;
            for (let i = n - 2048; i < n; i++) s += out[i] * out[i];
            const gain = Math.sqrt(s / 2048) / (0.01 / Math.SQRT2);
            if (gain > 0.9 && gain < 4) this.trim.gain.value = 1 / gain;
        } catch (e) { /* the guess stands */ }
    }

    // Work that would make the first click stutter (long buffers) is done a piece at a
    // time after start-up; whatever needs the result is wired up when it arrives.
    later(fn) { this.jobs.push(fn); }
    runJobs() {
        return new Promise((resolve) => {
            const next = () => {
                const job = this.jobs.shift();
                if (!job) { resolve(); return; }
                try { job(); } catch (e) { /* one missing layer is not worth a silent game */ }
                if (this.offline) next(); else setTimeout(next, 0);
            };
            next();
        });
    }

    now() { return this.offline ? this.t : this.ctx.currentTime; }
    // random numbers: the same every time when rendering to a file, so tests can measure
    rnd() {
        let s = this.seed;
        s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
        this.seed = s;
        return s / 4294967296;
    }
    buffer(channels) {
        const b = this.ctx.createBuffer(channels.length, channels[0].length, this.ctx.sampleRate);
        for (let c = 0; c < channels.length; c++) b.getChannelData(c).set(channels[c]);
        return b;
    }
    loop(buf, rate = 1) {
        const s = this.ctx.createBufferSource();
        s.buffer = buf; s.loop = true;
        s.playbackRate.value = rate;
        s.start(0, this.offline ? (buf.duration * 0.37) % buf.duration : Math.random() * buf.duration);
        return s;
    }
    noiseChannel(type, freq, q, gain, buf, dest) {
        const ctx = this.ctx;
        const src = this.loop(buf || this.noiseBuf);
        const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
        const g = ctx.createGain(); g.gain.value = gain;
        src.connect(f).connect(g).connect(dest || this.sfx);
        return { src, f, g };
    }
    // A slow random signal (brown noise played very slowly) added to a parameter: the
    // drift that keeps a steady sound from standing still.
    drift(param, depth, rate = 0.012) {
        const src = this.loop(this.brownBuf, rate);
        const g = this.ctx.createGain(); g.gain.value = depth;
        src.connect(g).connect(param);
        return g;
    }
    // A sine wobble on a parameter.
    lfo(param, hz, depth) {
        const o = this.ctx.createOscillator(); o.frequency.value = hz;
        const g = this.ctx.createGain(); g.gain.value = depth;
        o.connect(g).connect(param); o.start();
        return g;
    }
    pan(value = 0) {
        const ctx = this.ctx;
        if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = value; return p; }
        return ctx.createGain();      // old Safari: no panning, everything in the middle
    }
    distCurve(k) {
        const n = 1024, c = new Float32Array(n);
        for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; c[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); }
        return c;
    }

    setVolume(v, m) {
        this.vol = v; this.mus = m;
        if (!this.ok) return;
        const t = this.now();
        this.master.gain.setTargetAtTime(this.muted ? 0 : v, t, 0.05);
        // (round 11) the effects and ambience faders (Settings, Sound); dialogue ducks the ambience
        const st = this.settings || {};
        this.fxLevel = st.sfxVolume === undefined ? 1 : st.sfxVolume;
        this.ambLevel = st.ambienceVolume === undefined ? 1 : st.ambienceVolume;
        this.fxVol.gain.setTargetAtTime(this.fxLevel, t, 0.05);
        this.ambVol.gain.setTargetAtTime(this.ambLevel * (this.talkDuck || 1), t, 0.05);
        this.music.gain.setTargetAtTime(m * 0.55, t, 0.05);
        this.ui.gain.setTargetAtTime(v * 0.6, t, 0.05);
    }
    setMuted(m) { this.muted = m; if (this.ok) this.setVolume(this.settings.volume, this.settings.music); }
    // (round 11) Hooks for slow motion (and anything else that bends time): s is the game's
    // clock against real time (1 normal, 0.25 four times slower). The engines and the traffic
    // drop in pitch with it (pitchK), and everything is darkened by a low-pass that closes
    // as time slows (setMasterLowpass does the low-pass alone). Both glide, never step.
    setTimeScale(s = 1) {
        s = Math.max(0.05, Math.min(1, s));
        this.timeScale = s;
        this.pitchK = Math.sqrt(s);
        if (this.ok) this.setMasterLowpass(s >= 0.999 ? 22000 : 600 + 9000 * s * s, 0.12);
    }
    setMasterLowpass(hz = 22000, tc = 0.1) {
        if (!this.ok) return;
        this.cineLP.frequency.cancelScheduledValues(this.now());
        this.cineLP.frequency.setTargetAtTime(Math.max(80, Math.min(22000, hz)), this.now(), tc);
    }
    // (round 11) For a storm, a disaster or a cut-scene: the place's beds and the world's
    // effects turned down for a while (k 0..1 of their level), apart from the faders.
    setBedLevel(k = 1) { if (this.ambience) this.ambience.bedMix = Math.max(0, Math.min(2, k)); }

    // (round 11) How busy the sound is: the voices of the spatial pool in use against its size,
    // the cars going by that have a voice, the short sounds playing, the nodes made so far.
    census() {
        if (!this.ok) return null;
        const S = this.space, c = S.census(), amb = this.ambience;
        return {
            voices: c.shots + c.emitters, limit: c.size, shots: c.shots, emitters: c.emitters, hrtf: c.hrtf, maxBusy: S.stats.maxBusy,
            dropped: S.stats.dropped, stolen: S.stats.stolen, cars: amb.voices.filter((v) => v.agent).length, farCars: Math.round(amb.farCount),
            playing: this.playing, nodes: this.stats.created, place: amb.place, space: this.spaces.name, people: this.crowd ? this.crowd.count : 0,
            panic: this.crowd ? Math.round(this.crowd.panic * 100) / 100 : 0,
            asleep: amb.sleepers.filter((z) => !z.on).length + (this.crowd ? this.crowd.sleepers.filter((z) => !z.on).length : 0),
        };
    }

    // The quality tier sets the size of the voice pool and how many get HRTF panning.
    setQuality(q) { if (this.ok) this.space.setTier(q); }

    // Move a parameter smoothly to a value (never a step: steps click). The time constant
    // is never shorter than about half a frame (tcMin, set each frame from the frame's
    // length): a value that is set once a frame then glides from one frame's value to the
    // next instead of jumping in steps, which at 17 frames a second was a buzz of 17 small
    // steps a second on the engine's revs, the tyres and every moving sound's place.
    set(param, value, tc = 0.06) {
        if (!param || param.nhValue === value) return;
        param.nhValue = value;
        param.setTargetAtTime(value, this.now(), tc < this.tcMin ? this.tcMin : tc);
    }

    // ------------------------------------------------------------------ per frame
    update(dt, game) {
        if (!this.ok || (this.testing && game !== this.testing)) return;
        if (!this.offline) this.t = this.ctx.currentTime;
        // (half a frame, at most 80 ms: see set())
        this.tcMin = this.adaptiveTc === false ? 0 : Math.min(0.08, Math.max(0, dt) * 0.45);
        this.watchStrain(dt);
        this.score.update(dt, game);
        this.speech.update(dt, game);
        // (a near blast: the engine and the radio go down at once and come back over about two seconds)
        if (this.ducks && this.ducks.length) {
            const q = this.ducks, now = this.now();
            for (let i = 0; i < q.length; i += 3) if (q[i] <= now) { this.duck(q[i + 1], q[i + 2]); q.splice(i, 3); i -= 3; }
        }
        if (this.duckT > 0) this.duckT -= dt; else if (this.duckK > 0.001) this.duckK *= Math.exp(-dt / 0.8); else this.duckK = 0;
        const dk = Math.round((1 - 0.85 * Math.min(1, this.duckK)) * 100) / 100;
        if (dk !== this.duckSet) { this.duckSet = dk; this.veh.gain.setTargetAtTime(dk, this.now(), dk < 0.99 && this.duckT > 0 ? 0.015 : 0.6); }
        // (round 30: in the drive-in garage the car's engine is heard: rolling in, on the dyno, rolling out)
        if (game.state === 'workshop' && game.workshop && game.workshop.engineOn && game.vehicle) {
            this.ambience.quiet(); this.life.quiet(); this.crowd.quiet(); this.radio.quiet();
            this.vehicle.update(dt, game, game.vehicle);
            return;
        }
        if (game.state !== 'playing' && !(game.venues && game.venues.cur)) {      // (a game in a bar or a club: the room goes on sounding)
            this.vehicle.quiet();
            this.ambience.quiet();
            this.life.quiet();
            this.crowd.quiet();
            this.stores.quiet();
            this.radio.quiet();
            return;
        }
        const v = game.mode === 'drive' ? game.vehicle : null;
        this.listen(dt, game, v);
        this.vehicle.update(dt, game, v);
        this.ambience.update(dt, game, v);
        this.life.update(dt, game, v);
        this.crowd.update(dt, game, this.ambience);
        this.spaces.update(dt, this.ambience.space, v);
        this.stores.update(dt);
        this.space.update(dt);
        // radio in cars
        const inCar = this.radioAnywhere || (v && (v.type === 'car' || v.type === 'boat'));
        // (only where the radio is: on foot the same keys and the d-pad change the gun, and with
        // the weapon wheel open they step through a class)
        const tune = inCar && !(game.weapons && game.weapons.wheelOpen);
        if (tune && game.input.consume('radioNext')) { this.station = this.station >= STATIONS.length - 1 ? -1 : this.station + 1; this.radioText = ''; }
        if (tune && game.input.consume('radioPrev')) { this.station = this.station <= -1 ? STATIONS.length - 1 : this.station - 1; this.radioText = ''; }
        // "Outside music" (Settings, Sound; the phone's Spotify): the player's own radio stays silent
        // everywhere, so that music from another tab or app is not covered up (engines, guns and speech stay)
        const outside = !!this.settings.outsideMusic;
        // the HUD: the station, its kind of music, and the song on air (rebuilt only when one of them changes)
        if (outside) { if (this.shownStation !== -2) { this.shownStation = -2; this.radioText = 'Radio off: outside music'; } }
        else if (this.station >= 0) {
            const tt = this.radio.nowTitle(this.station);
            if (!this.radioText || tt !== this.nowTitle || this.shownStation !== this.station) {
                const rs = STATIONS[this.station];
                this.nowTitle = tt; this.shownStation = this.station;
                this.radioText = rs.link ? `Radio: Link\n${tt ? `Now playing: ${tt}` : 'Nothing pasted: copy a link, open the phone or the pause menu, press Ctrl+V'}`
                    : rs.mine ? `Radio: My Music\n${tt ? `Now playing: ${tt}` : this.radio.mine && this.radio.mine.songs.length ? 'Paused' : 'No songs yet: add them in the phone (Spotify)'}`
                    : `Radio: ${rs.name} (${rs.label})` + (tt ? `\n\u266A ${tt}` : '');
            }
        } else if (!this.radioText || this.shownStation !== -1) { this.shownStation = -1; this.radioText = 'Radio off'; }
        game.ui.setRadio(inCar ? this.radioText : '');
        // (round 17) the station changed (the keys, the phone, a car's My Music): the link player is told (one comparison a frame)
        if (this.station !== this.linkSeen) { const was = this.linkSeen; this.linkSeen = this.station; if (this.onStation) this.onStation(this.station, was); }
        // (the radio goes down under the chase music as it rises, and under speech)
        const sc = this.score.level, chase = sc > 0.25 ? Math.min(1, (sc - 0.25) / 0.5) : 0;
        // (round 11) dialogue on top of everything: the music goes down further (to 40 %) and the
        // place's beds a little (to 65 %), back over half a second when the line ends
        const talking = !!(this.speech.talking && this.speech.talking.kind !== 'dj');
        const talk = talking ? 0.4 : 1;
        const td = talking ? 0.65 : 1;
        if (td !== this.talkDuck) { this.talkDuck = td; this.ambVol.gain.setTargetAtTime(this.ambLevel * td, this.now(), talking ? 0.12 : 0.5); }
        // (a night club's own tune on foot: loud in the room, low and shut in through its walls: game/venues.js)
        const ven = !inCar && game.venues && game.venues.music.level > 0 ? game.venues.music : null;
        this.set(this.music.gain, inCar && this.station >= 0 && !outside ? Math.round(this.settings.music * 0.55 * (1 - 0.7 * chase) * talk * this.duckSet * 1000) / 1000 : ven ? Math.round(this.settings.music * 0.8 * ven.level * talk * 1000) / 1000 : 0, 0.3);
        if (this.radio.lp) this.set(this.radio.lp.frequency, ven && ven.muffle > 0.5 ? 240 : 11000, 0.15);
        // (round 29, the Mini edition: with the Music volume at nothing (Mini holds it there) the radio's band is not played at
        // all: each note it schedules is a handful of new sound nodes made on the game's thread, a burst at every beat, for a
        // sound nobody hears)
        const silent = this.miniEd && !(this.settings.music > 0);
        if (silent) { if (this.nextBeat) { this.nextBeat = 0; this.radio.cancelPending(); this.radio.cur = null; } }
        else if (inCar && this.station >= 0 && !outside) this.sequence(STATIONS[this.station]);
        else if (ven) this.sequence(STATIONS[ven.station]);
        else if (this.nextBeat) { this.nextBeat = 0; this.radio.cancelPending(); this.radio.cur = null; }
        this.radio.update(dt, game, inCar && !outside ? this.station : -1, v);
    }

    // (round 18) Is the audio thread keeping up? Where the browser counts the blocks the output
    // asked for and did not get in time (AudioContext.playbackStats), more than two in two
    // seconds raise the strain: fewer short sounds at once and no HRTF panning (spatial.js);
    // twenty seconds without one lower it again. Elsewhere it stays 0.
    watchStrain(dt) {
        if (this.offline) return;
        this.strainT += Math.min(0.5, Math.max(0, dt));
        if (this.strainT < 2) return;
        this.strainT = 0;
        let st = null;
        try { st = this.ctx.playbackStats; } catch (e) { st = null; }
        if (!st || typeof st.underrunEvents !== 'number') return;
        const n = st.underrunEvents, d = n - (this.underrunSeen ?? n);
        this.underrunSeen = n;
        if (d > 2) { this.underruns += d; this.strainClean = 0; if (this.strain < 2) this.strain++; }
        else if (this.strain > 0 && (this.strainClean += 2) >= 20) { this.strain--; this.strainClean = 0; }
    }

    // The listener is the camera; its velocity (for the Doppler shift) is the vehicle's
    // when driving, else worked out from where the camera was.
    listen(dt, game, v) {
        const cam = game.camera, p = cam.position;
        const lv = this.lv || (this.lv = { x: 0, y: 0, z: 0, px: p.x, py: p.y, pz: p.z });
        if (v && v.vel) { lv.x = v.vel.x || 0; lv.y = v.vel.y || 0; lv.z = v.vel.z || 0; }
        else if (dt > 0) {
            const k = Math.min(1, dt * 6), jump = Math.hypot(p.x - lv.px, p.z - lv.pz) > 30;
            lv.x += (jump ? -lv.x : (p.x - lv.px) / dt - lv.x) * k; lv.y += (jump ? -lv.y : (p.y - lv.py) / dt - lv.y) * k; lv.z += (jump ? -lv.z : (p.z - lv.pz) / dt - lv.z) * k;
        }
        lv.px = p.x; lv.py = p.y; lv.pz = p.z;
        this.space.listen(cam, game.world, lv);
    }

    // ------------------------------------------------------------------ one-shots
    // Sound takes time: a sound placed at a distance (a voice of the spatial pool) starts
    // that distance / 343 m/s late. The delay is the voice's (spatial.js), set when it was taken.
    dly(dest) { const v = dest && dest.nhVoice; return v && v.delay ? v.delay : 0; }
    // A near explosion: the engine and the radio duck, then come back over a second or two.
    duck(k, hold = 0.35) {
        if (k > this.duckK) this.duckK = k;
        if (hold > this.duckT) this.duckT = hold;
    }
    // The same at a time (the pressure wave of a blast reaches the ears when the sound does).
    duckAt(t, k, hold) {
        const q = this.ducks || (this.ducks = []);
        if (q.length < 6) q.push(t, k, hold);
    }
    // A burst of filtered noise.
    burst(gain, freq, decay, type = 'lowpass', q = 0.7, dest = null, at = 0) {
        if (!this.ok) return;
        const out0 = dest || this.sfx;
        const ctx = this.ctx, t = (at || this.now()) + this.dly(out0);
        const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
        const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
        const out = dest || this.sfx;
        s.connect(f).connect(g).connect(out);
        s.start(t, this.offline ? (t * 0.731) % 1.5 : Math.random() * 1.5); s.stop(t + decay + 0.05);
        this.track(s, g, out, t + decay + 0.05);
    }
    // A note: an oscillator with a short attack and an exponential fall.
    tone(freq, gain, dur, type = 'sine', slide = 0, dest = null, at = 0) {
        if (!this.ok) return;
        const ctx = this.ctx, t = (at || this.now()) + this.dly(dest || this.sfx);
        const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        const out = dest || this.sfx;
        o.connect(g).connect(out);
        o.start(t); o.stop(t + dur + 0.05);
        this.track(o, g, out, t + dur + 0.05);
    }
    // mat: what it hit ('car' by default; 'wall', 'prop', 'water' ...)
    impact(strength, own, mat) { if (this.ok) this.shots.impact(strength, own, undefined, mat); if (this.ok && strength > 14 && this.space) this.crowd.react(this.space.L.x, this.space.L.z, Math.min(1, strength / 30)); }
    // An explosion at a place (energy: the game's units, about 500 for a car): the blast from there,
    // late by distance, and for a close one the ears ring and everything else ducks.
    explosion(x, y, z, k = 1) { if (this.ok) this.at(x, y, z).explosion(k); }
    knock(mass, mat) { if (this.ok) this.shots.knock(mass, undefined, mat); }
    // breaking glass (game/glass.js): kind 'tempered' | 'laminated' | 'plate', k 0..1, near 0..1
    shatter(kind, k = 1, near = 1) { if (this.ok && near > 0) this.shots.shatter(this.now() + 0.001, kind, k, near, this.sfx); }
    glassCrack(near = 1) { if (this.ok && near > 0) this.shots.glassCrack(this.now() + 0.001, near, this.sfx); }
    glassTinkle(k = 0.3) { if (this.ok) this.shots.ping(this.now() + 0.001, 2500 + 5000 * this.rnd(), 0.04 * k, 0.04, this.sfx); }
    thud() { if (this.ok) this.shots.thud(); }
    toot(k, pan = 0) { if (this.ok) this.shots.toot(k, pan); }
    beep(kind) { if (this.ok) this.shots.beep(kind); }
    cash() { if (this.ok) this.shots.cash(); }
    fanfare() { if (this.ok) this.shots.fanfare(); }
    alert() { if (this.ok) this.shots.alert(); }
    click() { if (this.ok) this.shots.click(); }
    thunder(dist) { if (this.ok) this.ambience.thunder(dist); }

    // ------------------------------------------------------------------ the radio
    sequence(st) { this.radio.sequence(st); }
    playStep(st, step, t, spb) { this.radio.playStep(st, step, t, spb); }
}

// The handle audio.at() returns: the sounds of things that happen at a place, each
// through a voice of the spatial pool (or not at all when it would not be heard).
class Here {
    constructor(A) { this.A = A; this.x = 0; this.y = 0; this.z = 0; }
    out(kind, level) { const A = this.A; return A.ok ? A.space.shot(this.x, this.y, this.z, kind, level) : null; }
    burst(gain, freq, decay, type, q, delay = 0, kind = 'small') { const d = this.out(kind, gain); if (d) this.A.burst(gain, freq, decay, type, q, d, delay ? this.A.now() + delay : 0); return this; }
    tone(freq, gain, dur, type, slide, kind = 'small') { const d = this.out(kind, gain); if (d) this.A.tone(freq, gain, dur, type, slide, d); return this; }
    impact(strength, own, mat) { const d = this.out('impact', Math.min(1, strength / 18)); if (d) this.A.shots.impact(strength, own, d, mat); if (strength > 14 && this.A.crowd) this.A.crowd.react(this.x, this.z, Math.min(1, strength / 30)); return this; }
    knock(mass, mat) { const d = this.out('impact', 0.5); if (d) this.A.shots.knock(mass, d, mat); return this; }
    thud() { const d = this.out('impact', 0.4); if (d) this.A.shots.thud(d); return this; }
    glass(k = 1) { const d = this.out('glass', k); if (d) this.A.shots.glass(this.A.now() + 0.001, k, d); return this; }
    toot(k = 1) { const d = this.out('horn', k); if (d) this.A.shots.toot(k, 0, d); return this; }
    explosion(k = 1) {
        const A = this.A, L = A.space.L, dist = Math.hypot(this.x - L.x, this.y - L.y, this.z - L.z);
        const d = this.out('blast', 2 * k);
        if (d) A.shots.explosion(k, d, dist);
        if (A.crowd) A.crowd.react(this.x, this.z, 1);
        // the pressure wave reaches the ears at 343 m/s: the ducking and the ringing start then
        if (dist < 90 * Math.sqrt(k)) A.shots.shock(k, dist);
        return this;
    }
    sparks(k = 1) { const d = this.out('small', k); if (d) this.A.shots.sparks(k, d); return this; }
    shout(kind = 'shout') { if (this.A.ok) this.A.life.voice(kind, this.x, this.y, this.z); return this; }
    footstep(surface = 'asphalt', k = 1) { if (this.A.ok) this.A.life.step(this.x, this.y, this.z, surface, k); return this; }
}

// Straight up to 0.66, then bending over so that nothing leaves above 0.84 of full scale
// (-1.5 dBFS: the true peak, between the samples, stays under -1 dBFS).
function softClipCurve() {
    const n = 4097, c = new Float32Array(n), knee = 0.66, room = 0.18;
    for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
        const y = a <= knee ? a : knee + room * Math.tanh((a - knee) / room);
        c[i] = x < 0 ? -y : y;
    }
    return c;
}
