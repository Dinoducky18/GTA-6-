// The sound of the weather beyond rain and thunder (ambience.js has those), and of the
// disasters. Made the way the rest of the sound is: noise through filters that drift,
// impulses for what crackles and clatters, every level moved smoothly, no audio files.
//
//   gale      a howl that rises with the wind, and a whistle on top in a storm
//   hail      a clatter of hard ticks, duller on a car's roof
//   snow      the hush of falling snow (and the city gets quieter under it)
//   dust      sand hissing past
//   tornado   a roar with a beat in it, by distance and direction
//   quake     a rumble far below everything else
//   flood     rushing water
//   fire      crackle and a low roar, by distance
//   warning   the civil-defence siren: one tone that climbs for five seconds and falls
//   response  the sirens of the emergency vehicles at the scene (the police siren's
//             maker in ambience.js)
// The game hands update() a small state object each frame (game/weather/wxgame.js).
// Everything goes to the "outside" bus (muffled in a car or a building). The tornado, a
// fire and the emergency sirens are emitters of the spatial pool (spatial.js): placed
// where they are (x, z when the state gives them, else from the distance and the side),
// darkened by the air and by buildings in the way. Their level stays the one the game
// works out (it already falls with distance), so their emitters do not attenuate again.

import { makeDroplets, makeGravel } from './dsp.js';

// placed, not attenuated: the game's level for it already falls with distance
const PLACED = { ref: 1e5, roll: 0, max: 1e6, pri: 3 };

export class WeatherAudio {
    constructor(A) {
        this.A = A;
        A.withBus(A.outside, () => this.build(A));
    }

    build(A) {
        const ctx = A.ctx;
        const swell = (ch, depth, rate) => {
            const m = ctx.createGain(); m.gain.value = 1;
            ch.g.disconnect(); ch.g.connect(m).connect(A.sfx);
            A.drift(m.gain, depth, rate);
            return m;
        };
        // ---- gale
        this.howl = A.noiseChannel('bandpass', 260, 1.1, 0, A.pinkBuf);
        swell(this.howl, 0.7, 0.03); A.drift(this.howl.f.detune, 900, 0.025);
        this.whistle = A.noiseChannel('bandpass', 1500, 9, 0, A.pinkBuf);
        swell(this.whistle, 0.9, 0.05); A.drift(this.whistle.f.detune, 700, 0.04);
        // ---- hail
        this.hail = ctx.createGain(); this.hail.gain.value = 0;
        this.hailF = ctx.createBiquadFilter(); this.hailF.type = 'highpass'; this.hailF.frequency.value = 2200;
        this.hailF.connect(this.hail).connect(A.sfx);
        this.hailRoof = ctx.createGain(); this.hailRoof.gain.value = 0;
        this.hailRoofF = ctx.createBiquadFilter(); this.hailRoofF.type = 'bandpass'; this.hailRoofF.frequency.value = 900; this.hailRoofF.Q.value = 1.2;
        this.hailRoofF.connect(this.hailRoof).connect(A.dry);
        A.later(() => { const s = A.loop(A.buffer(makeGravel(ctx.sampleRate, 4.3, 70, 41)), 1.25); s.connect(this.hailF); s.connect(this.hailRoofF); });
        // ---- snow, dust
        this.snow = A.noiseChannel('lowpass', 520, 0.5, 0, A.pinkBuf);
        swell(this.snow, 0.5, 0.02);
        this.dust = A.noiseChannel('bandpass', 5200, 0.7, 0, A.noiseBuf);
        swell(this.dust, 0.9, 0.06);
        // ---- tornado: a low roar that beats, and a higher rush
        this.torLow = A.noiseChannel('lowpass', 110, 0.9, 0, A.brownBuf);
        this.torMid = A.noiseChannel('bandpass', 420, 0.8, 0, A.pinkBuf);
        this.torEm = A.space.emitter(PLACED);
        this.torPan = ctx.createGain();
        for (const ch of [this.torLow, this.torMid]) { ch.g.disconnect(); ch.g.connect(this.torPan); }
        this.torBeat = ctx.createGain(); this.torBeat.gain.value = 0.75;
        this.torPan.connect(this.torBeat).connect(this.torEm.input);
        A.lfo(this.torBeat.gain, 2.3, 0.22); A.drift(this.torBeat.gain, 0.5, 0.05);
        // ---- earthquake
        this.quake = A.noiseChannel('lowpass', 62, 1.4, 0, A.brownBuf);
        swell(this.quake, 0.8, 0.09);
        this.rattle = ctx.createGain(); this.rattle.gain.value = 0; this.rattle.connect(A.sfx);
        A.later(() => { const s = A.loop(A.buffer(makeGravel(ctx.sampleRate, 3.7, 40, 43)), 0.8); s.connect(this.rattle); });
        // ---- flood
        this.flood = A.noiseChannel('bandpass', 620, 0.5, 0, A.pinkBuf);
        swell(this.flood, 0.8, 0.03); A.lfo(this.flood.f.detune, 0.21, 300);
        // ---- fire
        this.fireRoar = A.noiseChannel('lowpass', 260, 0.6, 0, A.brownBuf);
        swell(this.fireRoar, 0.7, 0.06);
        this.crackle = ctx.createGain(); this.crackle.gain.value = 0;
        this.fireEm = A.space.emitter(PLACED);
        this.cracklePan = this.fireEm.input;
        const cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 2600; cf.Q.value = 0.6;
        cf.connect(this.crackle).connect(this.cracklePan);
        this.fireRoar.g.disconnect(); this.fireRoar.g.connect(this.cracklePan);
        A.later(() => { A.loop(A.buffer(makeDroplets(ctx.sampleRate, 4.9, 24, 44)), 0.6).connect(cf); });
        // ---- the warning siren: a rotor that spins up and runs down
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 300;
        const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 300 * 1.2;
        const lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 0.1;
        const depth = ctx.createGain(); depth.gain.value = 500;          // cents either side
        lfo.connect(depth); depth.connect(o.detune); depth.connect(o2.detune);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.7;
        const far = ctx.createBiquadFilter(); far.type = 'bandpass'; far.frequency.value = 700; far.Q.value = 0.5;
        this.warn = ctx.createGain(); this.warn.gain.value = 0;
        const half = ctx.createGain(); half.gain.value = 0.5;
        o.connect(half); o2.connect(half);
        half.connect(lp).connect(far).connect(this.warn).connect(A.sfx);
        o.start(); o2.start(); lfo.start();
        // ---- emergency vehicles at the scene
        this.sirenEm = A.space.emitter(PLACED);
        this.siren = A.ambience.makeSiren(this.sirenEm.input);
        this.knockT = 2;
    }

    // Put an emitter where the state says: x, z if given, else d metres away on the side
    // of pan (-1 left .. 1 right of the camera).
    place(em, o, gain, d) {
        const S = this.A.space, L = S.L;
        let x = o.x, z = o.z;
        if (x === undefined || z === undefined) {
            const a = Math.asin(Math.max(-1, Math.min(1, o.pan || 0)));
            const fx = S.F.x * Math.cos(a) + S.R.x * Math.sin(a), fz = S.F.z * Math.cos(a) + S.R.z * Math.sin(a), l = Math.hypot(fx, fz) || 1;
            x = L.x + fx / l * d; z = L.z + fz / l * d;
        }
        em.set(x, o.y === undefined ? L.y : o.y, z, gain);
    }

    quiet() {
        const A = this.A;
        this.torEm.off(); this.fireEm.off(); this.sirenEm.off();
        for (const g of [this.howl.g.gain, this.whistle.g.gain, this.hail.gain, this.hailRoof.gain, this.snow.g.gain, this.dust.g.gain, this.torLow.g.gain, this.torMid.g.gain,
            this.quake.g.gain, this.rattle.gain, this.flood.g.gain, this.fireRoar.g.gain, this.crackle.gain, this.warn.gain, this.siren.gain]) A.set(g, 0, 0.2);
    }

    // s: { wind (m/s), hail, snow, dust (0..1), roofed, tornado: { d, pan } | null, quake (0..1), flood (0..1),
    //      fire: { k (0..1), pan } | null, warning (0..1), siren: { d, pan } | null, debris (0..1) }
    update(dt, s) {
        const A = this.A, roofed = s.roofed ? 1 : 0;
        const gale = Math.max(0, Math.min(1.6, (s.wind - 7) / 22));
        A.set(this.howl.g.gain, Math.round(gale * (roofed ? 0.11 : 0.2) * 200) / 200, 0.8);
        A.set(this.howl.f.frequency, Math.round(220 + 260 * gale), 1.2);
        A.set(this.whistle.g.gain, Math.round(Math.max(0, gale - 0.45) * (roofed ? 0.05 : 0.09) * 200) / 200, 0.9);
        A.set(this.hail.gain, Math.round(s.hail * (roofed ? 0.12 : 0.34) * 100) / 100, 0.4);
        A.set(this.hailRoof.gain, Math.round(s.hail * roofed * 0.5 * 100) / 100, 0.4);
        A.set(this.snow.g.gain, Math.round(s.snow * 0.05 * 200) / 200, 1.5);
        A.set(this.dust.g.gain, Math.round(s.dust * (roofed ? 0.05 : 0.1) * 200) / 200, 0.8);
        // tornado
        const t = s.tornado;
        if (t) {
            const near = 1 / (1 + (t.d / 140) * (t.d / 140));
            A.set(this.torLow.g.gain, Math.round((0.12 + 0.9 * near) * 100) / 100 * Math.min(1, 900 / Math.max(120, t.d)), 0.3);
            A.set(this.torMid.g.gain, Math.round(0.5 * near * 100) / 100, 0.3);
            A.set(this.torLow.f.frequency, Math.round(80 + 160 * near), 0.4);
            this.place(this.torEm, t, 1, Math.max(40, t.d));
        } else { A.set(this.torLow.g.gain, 0, 0.8); A.set(this.torMid.g.gain, 0, 0.8); this.torEm.off(); }
        // earthquake
        A.set(this.quake.g.gain, Math.round(Math.min(1, s.quake) * 1.3 * 50) / 50, 0.15);
        A.set(this.rattle.gain, Math.round(Math.min(1, s.quake) * 0.35 * 50) / 50, 0.15);
        A.set(this.flood.g.gain, Math.round(Math.min(1, s.flood) * 0.16 * 100) / 100, 0.8);
        // fire
        const f = s.fire;
        A.set(this.fireRoar.g.gain, f ? Math.round(f.k * 0.55 * 100) / 100 : 0, 0.5);
        A.set(this.crackle.gain, f ? Math.round(f.k * 0.5 * 100) / 100 : 0, 0.4);
        if (f) this.place(this.fireEm, f, 1, f.d || 60); else this.fireEm.off();
        // sirens
        A.set(this.warn.gain, Math.round(Math.min(1, s.warning) * 0.07 * 200) / 200, 1.2);
        const e = s.siren, S = this.siren;
        if (e && e.d < 260) {
            A.set(S.lfo, e.d < 40 ? 3.3 : 0.24, 0.4);
            A.set(S.gain, Math.round(0.14 / (1 + Math.pow(e.d / 25, 1.3)) * Math.min(1, (260 - e.d) / 60) * 500) / 500, 0.15);
            this.place(this.sirenEm, e, 1, e.d);
        } else { A.set(S.gain, 0, 0.3); this.sirenEm.off(); }
        // things the wind throws about: a knock now and then
        if (s.debris > 0.05) {
            this.knockT -= dt * s.debris;
            if (this.knockT <= 0) {
                // somewhere round the listener
                this.knockT = 0.6 + 2.2 * A.rnd();
                const L = A.space.L, a = A.rnd() * 6.283, r = 6 + 30 * A.rnd();
                A.at(L.x + Math.cos(a) * r, L.y - 1, L.z + Math.sin(a) * r).knock(8 + 60 * A.rnd());
            }
        }
    }
}
