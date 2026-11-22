// Sounds that happen once: crashes (a thump, crumpling metal that rings in a handful of
// modes, glass), street furniture knocked over, a body bumped, the car door, the
// indicator relay, a turbo's blow-off, far-off horns and passing cars, and the small
// sounds of menus, races and money.

// the ring of a steel panel: mode frequencies as multiples of the lowest
const PANEL = [1, 1.58, 2.24, 2.92, 3.55, 4.6, 5.9];
const REED = [0, 1, 0.9, 0.7, 0.75, 0.55, 0.45, 0.35, 0.25, 0.18, 0.12];

export class OneShots {
    constructor(A) {
        this.A = A;
        this.reed = A.ctx.createPeriodicWave(new Float32Array(REED.length), new Float32Array(REED));
    }

    // One decaying partial: a sine that starts at zero, so it cannot click.
    ping(t, freq, gain, decay, dest, drop = 1) {
        const A = this.A, ctx = A.ctx;
        const o = ctx.createOscillator(); o.frequency.setValueAtTime(freq, t);
        if (drop !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * drop), t + decay);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.0015); g.gain.setTargetAtTime(0, t + 0.0015, decay / 4);
        o.connect(g).connect(dest);
        o.start(t); o.stop(t + decay * 1.6 + 0.05);
    }

    // A hit of strength 0..1 on sheet metal.
    metal(t, k, dest, base) {
        const A = this.A;
        const f0 = base * (0.85 + 0.3 * A.rnd());
        for (let i = 0; i < PANEL.length; i++) {
            const f = f0 * PANEL[i] * (0.97 + 0.06 * A.rnd());
            this.ping(t + 0.001 * i, f, 0.24 * k / (1 + 0.55 * i), (0.26 + 0.2 * k) / (1 + 0.45 * i), dest, 0.985);
        }
        // the crumple: bursts of noise in the panel's range, a few of them close together
        const n = 2 + Math.floor(k * 4);
        for (let j = 0; j < n; j++) {
            const at = t + (j ? 0.012 + 0.11 * A.rnd() * j / n : 0);
            A.burst(0.75 * k * (j ? 0.5 : 1), 500 + 1400 * A.rnd(), 0.05 + 0.1 * k, 'bandpass', 1.2, dest, at);
        }
        A.burst(0.22 * k, 3200 + 2000 * A.rnd(), 0.04 + 0.05 * k, 'highpass', 0.7, dest, t);
    }

    glass(t, k, dest) {
        const A = this.A;
        const n = 6 + Math.floor(10 * k);
        for (let j = 0; j < n; j++) {
            const at = t + 0.45 * Math.pow(A.rnd(), 1.6);
            this.ping(at, 2600 + 6500 * A.rnd(), 0.05 * k * (0.4 + 0.6 * A.rnd()), 0.03 + 0.07 * A.rnd(), dest);
        }
        A.burst(0.16 * k, 5200, 0.3, 'highpass', 0.7, dest, t);
    }

    // A crash. strength: closing speed in m/s; own: the player's own car.
    impact(strength, own) {
        const A = this.A, t = A.now() + 0.001;
        const k = Math.min(1, strength / 18) * (own ? 1 : 0.6);
        if (k < 0.03) return;
        // the thump of the mass behind it
        this.ping(t, 62 + 30 * A.rnd(), 1.0 * k, 0.28 + 0.2 * k, A.sfx, 0.55);
        A.burst(0.8 * k, 170, 0.14 + 0.1 * k, 'lowpass', 0.8, A.sfx, t);
        this.metal(t, k, A.sfx, 150);
        if (k > 0.5) this.glass(t + 0.02, (k - 0.4) / 0.6, A.sfx);
    }

    // Street furniture goes over: light things clang, heavy ones thud and ring low.
    knock(mass) {
        const A = this.A, t = A.now() + 0.001;
        const k = Math.min(1, mass / 150);
        this.ping(t, 80 + 60 * (1 - k), 0.3 + 0.25 * k, 0.16, A.sfx, 0.6);
        this.metal(t, 0.3 + 0.3 * k, A.sfx, 520 - 300 * k);
    }

    // Something soft against the bodywork.
    thud() {
        const A = this.A, t = A.now() + 0.001;
        this.ping(t, 85, 0.5, 0.2, A.sfx, 0.5);
        A.burst(0.3, 320, 0.12, 'lowpass', 0.7, A.sfx, t);
    }

    // The car door: the latch, then the door's weight against the seal.
    door(t, closing) {
        const A = this.A;
        A.burst(0.07, 2800, 0.02, 'bandpass', 2, A.dry, t + 0.3);
        this.ping(t + 0.315, 2100, 0.03, 0.03, A.dry);
        this.ping(t + 0.33, closing ? 95 : 120, 0.3, 0.13, A.dry, 0.6);
        A.burst(0.22, 240, 0.09, 'lowpass', 0.8, A.dry, t + 0.33);
        this.ping(t + 0.335, 410, 0.035, 0.09, A.dry);
    }

    // The indicator relay: tick as the lamp comes on, a duller tock as it goes off.
    indicator(on) {
        const A = this.A, t = A.now() + 0.001;
        A.burst(0.22, on ? 3100 : 2300, 0.012, 'bandpass', 3, A.dry, t);
        this.ping(t, on ? 1450 : 1050, 0.09, 0.016, A.dry);
        this.ping(t, on ? 340 : 290, 0.05, 0.03, A.dry);
    }

    // A turbo letting go of its pressure.
    blowoff(k) {
        const A = this.A, ctx = A.ctx, t = A.now() + 0.001;
        const s = ctx.createBufferSource(); s.buffer = A.noiseBuf;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
        f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(1300, t + 0.3);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1 * k, t + 0.015); g.gain.setTargetAtTime(0, t + 0.03, 0.09);
        s.connect(f).connect(g).connect(A.sfx);
        s.start(t, 0.3); s.stop(t + 0.6);
    }

    // A car heard passing a few streets away.
    whoosh(t, gain, dur, pan) {
        const A = this.A, ctx = A.ctx;
        const s = ctx.createBufferSource(); s.buffer = A.pinkBuf; s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.6;
        f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(820, t + dur * 0.45); f.frequency.linearRampToValueAtTime(420, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.45); g.gain.linearRampToValueAtTime(0, t + dur);
        const p = A.pan(pan);
        if (p.pan) p.pan.linearRampToValueAtTime(-pan, t + dur);
        s.connect(f).connect(g).connect(p).connect(A.sfx);
        s.start(t, 0.5); s.stop(t + dur + 0.05);
        s.onended = () => { p.disconnect(); };
    }

    // A horn: two reeds a third apart that speak a little flat and settle.
    horn(t, gain, dur, pan = 0, freq = 420, lowpass = 9000) {
        const A = this.A, ctx = A.ctx;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lowpass;
        const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 2300; body.Q.value = 0.9; body.gain.value = 8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(gain, t, 0.012); g.gain.setTargetAtTime(0, t + dur, 0.03);
        const p = A.pan(pan);
        body.connect(lp).connect(g).connect(p).connect(A.sfx);
        const end = t + dur + 0.25;
        for (const k of [1, 1.228]) {
            const o = ctx.createOscillator(); o.setPeriodicWave(this.reed); o.frequency.value = freq * k;
            o.detune.setValueAtTime(-50, t); o.detune.setTargetAtTime(0, t, 0.03);
            o.connect(body); o.start(t); o.stop(end);
            if (k === 1) o.onended = () => { p.disconnect(); };
        }
    }
    toot(k, pan = 0) {
        const A = this.A;
        this.horn(A.now() + 0.001, 0.05 * k, 0.22 + 0.3 * A.rnd(), pan, 360 + 110 * A.rnd(), 1500 + 6000 * k);
    }

    // ---------------------------------------------------------------- menus, races, money
    // A soft note: a sine with a little second harmonic, a quick rise and a long fall.
    chime(t, freq, gain, dur, dest) {
        this.ping(t, freq, gain, dur, dest);
        this.ping(t, freq * 2.005, gain * 0.28, dur * 0.6, dest);
        this.ping(t, freq * 3.01, gain * 0.1, dur * 0.35, dest);
    }
    click() {
        const A = this.A, t = A.now() + 0.001;
        A.burst(0.06, 3400, 0.012, 'bandpass', 2.5, A.ui, t);
        this.ping(t, 1250, 0.05, 0.03, A.ui);
    }
    beep(kind) {
        const A = this.A, t = A.now() + 0.001;
        if (kind === 3) {
            // not allowed: two dull knocks
            for (const d of [0, 0.13]) { this.ping(t + d, 150, 0.22, 0.1, A.ui, 0.8); this.ping(t + d, 301, 0.08, 0.07, A.ui); }
            return;
        }
        if (kind === 1) { this.chime(t, 1320, 0.2, 0.7, A.ui); this.chime(t, 1980, 0.07, 0.5, A.ui); return; }
        if (kind === 2) { this.chime(t, 990, 0.16, 0.22, A.ui); this.chime(t + 0.07, 1320, 0.16, 0.3, A.ui); return; }
        this.chime(t, 660, 0.2, 0.2, A.ui);
    }
    cash() {
        const A = this.A, t = A.now() + 0.001;
        A.burst(0.08, 6000, 0.03, 'highpass', 0.7, A.ui, t);
        this.chime(t, 1047, 0.13, 0.16, A.ui);
        this.chime(t + 0.09, 1568, 0.15, 0.45, A.ui);
        for (let i = 0; i < 4; i++) this.ping(t + 0.1 + 0.03 * i, 3800 + 900 * A.rnd(), 0.025, 0.05, A.ui);
    }
    fanfare() {
        const A = this.A, ctx = A.ctx, t = A.now() + 0.001;
        // brass: a bright wave that opens up as each note speaks
        const notes = [[523.25, 0, 0.16], [659.25, 0.13, 0.16], [783.99, 0.26, 0.16], [1046.5, 0.39, 0.7], [783.99, 0.39, 0.7], [523.25, 0.39, 0.7]];
        for (const [f, at, dur] of notes) {
            const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
            const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1;
            lp.frequency.setValueAtTime(f * 1.2, t + at); lp.frequency.linearRampToValueAtTime(f * 4.5, t + at + 0.06); lp.frequency.setTargetAtTime(f * 2, t + at + 0.06, 0.2);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(0.085, t + at + 0.03); g.gain.setTargetAtTime(0.055, t + at + 0.03, 0.1); g.gain.setTargetAtTime(0, t + at + dur, 0.08);
            o.connect(lp).connect(g).connect(A.ui);
            o.start(t + at); o.stop(t + at + dur + 0.5);
        }
    }
    // The police have noticed: a radio's squelch and two tones.
    alert() {
        const A = this.A, t = A.now() + 0.001;
        A.burst(0.07, 2400, 0.06, 'bandpass', 1.5, A.ui, t);
        this.chime(t + 0.05, 880, 0.12, 0.2, A.ui);
        this.chime(t + 0.25, 660, 0.12, 0.3, A.ui);
        A.burst(0.05, 2400, 0.09, 'bandpass', 1.5, A.ui, t + 0.55);
    }
}
