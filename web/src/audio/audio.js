// All sound is synthesized with WebAudio: no audio files. Engines follow rpm and load,
// tyres squeal with slip, wind rises with speed, rain and thunder follow the weather,
// the city hums, crashes thump, horns and sirens sound, and three radio stations play
// music made up by a little sequencer as you drive.
//
// This file is the mixing desk: the context, the buses, the reverb, the limiter, the
// volume, and the per-frame update that hands the game's state to the parts.
//   dsp.js       the engine as firing pulses, and buffers computed at start-up
//   engine.js    that engine as an AudioWorklet (ScriptProcessor where there is none)
//   vehicle.js   the player's vehicle: engine, turbo, jet, tyres and road, wind, horn
//   ambience.js  rain, thunder, the city, the sea, sirens, traffic going by
//   oneshots.js  crashes, knocks, doors, the indicator, menu and race sounds
//   radio.js     the three stations
// Rules that keep it from sounding like a synthesizer: nothing is a bare oscillator
// where the real thing is noise or impulses; every parameter is smoothed
// (setTargetAtTime), never stepped; everything that lasts has slow random movement that
// runs in the audio graph, not in the frame loop; the world's sounds share one reverb
// whose amount follows the buildings around the listener.

import { makeNoise, makeImpulse } from './dsp.js';
import { VehicleSound } from './vehicle.js';
import { Ambience } from './ambience.js';
import { OneShots } from './oneshots.js';
import { Radio, STATIONS } from './radio.js';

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
        const ctx = offlineCtx || new AC();
        this.ctx = ctx;
        this.offline = !!offlineCtx;
        this.seed = this.offline ? 20241121 : ((Date.now() ^ 0x9e3779b9) >>> 0) || 1;
        this.master = ctx.createGain();
        this.master.gain.value = 0;
        // the end of the chain: a limiter, then a soft clip that cannot pass full scale
        this.comp = ctx.createDynamicsCompressor();
        this.comp.threshold.value = COMP.threshold; this.comp.knee.value = COMP.knee; this.comp.ratio.value = COMP.ratio;
        this.comp.attack.value = COMP.attack; this.comp.release.value = COMP.release;
        this.trim = ctx.createGain(); this.trim.gain.value = Math.pow(10, -MAKEUP_DB / 20);
        this.clip = ctx.createWaveShaper(); this.clip.curve = softClipCurve();
        this.master.connect(this.comp).connect(this.trim).connect(this.clip).connect(ctx.destination);
        this.sfx = ctx.createGain(); this.sfx.connect(this.master);          // the world: goes to the reverb too
        this.dry = ctx.createGain(); this.dry.connect(this.master);          // close sounds without reverb
        this.music = ctx.createGain(); this.music.connect(this.master);
        this.ui = ctx.createGain(); this.ui.gain.value = 0; this.ui.connect(this.comp);   // menus: heard while the world is muted
        // noise buffers
        this.noiseBuf = this.buffer([makeNoise(ctx.sampleRate, 2, 'white', 11)]);
        this.brownBuf = this.buffer([makeNoise(ctx.sampleRate, 2.6, 'brown', 12)]);
        this.pinkBuf = this.buffer([makeNoise(ctx.sampleRate, 3.1, 'pink', 13)]);
        // the reverb: one impulse response, more of it between tall buildings
        this.send = ctx.createGain(); this.send.gain.value = 0.12;
        this.verbOut = ctx.createGain(); this.verbOut.gain.value = 0.9;
        this.sfx.connect(this.send);
        this.verbOut.connect(this.master);
        this.later(() => {
            if (!ctx.createConvolver) return;
            const conv = ctx.createConvolver();
            conv.normalize = false;
            conv.buffer = this.buffer(makeImpulse(ctx.sampleRate, 2.0, 5, { rt60: 1.7 }));
            this.send.connect(conv).connect(this.verbOut);
        });
        this.shots = new OneShots(this);
        this.vehicle = new VehicleSound(this);
        this.ambience = new Ambience(this);
        this.radio = new Radio(this);
        // names from before the rebuild, kept for anything that reaches in
        this.eng = this.vehicle; this.horn = this.vehicle.hornGain.gain; this.sirenG = this.ambience.siren.gain;
        this.ok = true;
        this.setVolume(this.settings.volume, this.settings.music);
        this.ready = Promise.all([this.vehicle.engine.ready, this.runJobs(), this.calibrate()]);
    }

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
        this.music.gain.setTargetAtTime(m * 0.55, t, 0.05);
        this.ui.gain.setTargetAtTime(v * 0.6, t, 0.05);
    }
    setMuted(m) { this.muted = m; if (this.ok) this.setVolume(this.settings.volume, this.settings.music); }

    // Move a parameter smoothly to a value (never a step: steps click).
    set(param, value, tc = 0.06) {
        if (!param || param.nhValue === value) return;
        param.nhValue = value;
        param.setTargetAtTime(value, this.now(), tc);
    }

    // ------------------------------------------------------------------ per frame
    update(dt, game) {
        if (!this.ok || (this.testing && game !== this.testing)) return;
        if (!this.offline) this.t = this.ctx.currentTime;
        if (game.state !== 'playing') {
            this.vehicle.quiet();
            this.ambience.quiet();
            return;
        }
        const v = game.mode === 'drive' ? game.vehicle : null;
        this.vehicle.update(dt, game, v);
        this.ambience.update(dt, game, v);
        // radio in cars
        const inCar = this.radioAnywhere || (v && (v.type === 'car' || v.type === 'boat'));
        // (only where the radio is: on foot the same keys and the d-pad change the gun, and with
        // the weapon wheel open they step through a class)
        const tune = inCar && !(game.weapons && game.weapons.wheelOpen);
        if (tune && game.input.consume('radioNext')) { this.station = this.station >= STATIONS.length - 1 ? -1 : this.station + 1; this.radioText = ''; }
        if (tune && game.input.consume('radioPrev')) { this.station = this.station <= -1 ? STATIONS.length - 1 : this.station - 1; this.radioText = ''; }
        if (!this.radioText) this.radioText = this.station >= 0 ? `Radio: ${STATIONS[this.station].name}` : 'Radio off';
        game.ui.setRadio(inCar ? this.radioText : '');
        this.set(this.music.gain, inCar && this.station >= 0 ? this.settings.music * 0.55 : 0, 0.3);
        if (inCar && this.station >= 0) this.sequence(STATIONS[this.station]);
        else this.nextBeat = 0;
    }

    // ------------------------------------------------------------------ one-shots
    // A burst of filtered noise.
    burst(gain, freq, decay, type = 'lowpass', q = 0.7, dest = null, at = 0) {
        if (!this.ok) return;
        const ctx = this.ctx, t = at || this.now();
        const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
        const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
        s.connect(f).connect(g).connect(dest || this.sfx);
        s.start(t, this.offline ? (t * 0.731) % 1.5 : Math.random() * 1.5); s.stop(t + decay + 0.05);
    }
    // A note: an oscillator with a short attack and an exponential fall.
    tone(freq, gain, dur, type = 'sine', slide = 0, dest = null, at = 0) {
        if (!this.ok) return;
        const ctx = this.ctx, t = (at || this.now());
        const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(dest || this.sfx);
        o.start(t); o.stop(t + dur + 0.05);
    }
    impact(strength, own) { if (this.ok) this.shots.impact(strength, own); }
    knock(mass) { if (this.ok) this.shots.knock(mass); }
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

// Straight up to 0.7, then bending over so that nothing leaves above 0.92 of full scale.
function softClipCurve() {
    const n = 4097, c = new Float32Array(n), knee = 0.7, room = 0.27;
    for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
        const y = a <= knee ? a : knee + room * Math.tanh((a - knee) / room);
        c[i] = x < 0 ? -y : y;
    }
    return c;
}
