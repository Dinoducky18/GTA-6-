// Sounds that happen once: crashes (a thump, crumpling metal that rings in a handful of
// modes, glass), street furniture knocked over, a body bumped, the car door, the
// indicator relay, a turbo's blow-off, a gear change, an explosion, sparks, far-off horns
// and passing cars, and the small sounds of menus, races and money.
// The sounds of the world take a destination: a voice of the spatial pool (audio.at(),
// spatial.js) when they happen somewhere, A.sfx when they happen to the player.

// the ring of a steel panel: mode frequencies as multiples of the lowest
// how loud a crash is against the rest (guns and explosions are the loudest things, then crashes)
const CRASH_LEVEL = 0.33;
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
        t += A.dly(dest);         // (late by the distance, when it is from a place)
        const o = ctx.createOscillator(); o.frequency.setValueAtTime(freq, t);
        if (drop !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * drop), t + decay);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.0015); g.gain.setTargetAtTime(0, t + 0.0015, decay / 4);
        o.connect(g).connect(dest);
        o.start(t); o.stop(t + decay * 1.6 + 0.05);
        A.track(o, g, dest, t + decay * 1.6 + 0.05);
    }

    // A hit of strength 0..1 on sheet metal.
    metal(t, k, dest, base, lv = 1) {
        const A = this.A;
        const f0 = base * (0.85 + 0.3 * A.rnd());
        // far off (faint through its voice) the upper modes are lost anyway: fewer nodes
        const faint = dest && dest.nhVoice && dest.nhVoice.g < 0.12;
        for (let i = 0; i < (faint ? 3 : PANEL.length); i++) {
            const f = f0 * PANEL[i] * (0.97 + 0.06 * A.rnd());
            // (a harder blow excites the higher modes of the panel far more than a light one: a tap is dull, a smash rings)
            this.ping(t + 0.001 * i, f, 0.24 * Math.pow(k, 1 + 0.25 * i) * lv / (1 + 0.55 * i), (0.26 + 0.2 * k) / (1 + 0.45 * i), dest, 0.985);
        }
        // the crumple: bursts of noise in the panel's range, a few of them close together
        const n = faint ? 1 : 2 + Math.floor(k * 4);
        for (let j = 0; j < n; j++) {
            const at = t + (j ? 0.012 + 0.11 * A.rnd() * j / n : 0);
            // (round 30: the band climbs with the energy: a tap is a dull knock, a smash a bright crunch)
            A.burst(0.75 * k * lv * (j ? 0.5 : 1), (300 + 700 * k) * (1 + 1.5 * A.rnd()), 0.05 + 0.1 * k, 'bandpass', 1.2, dest, at);
        }
        A.burst(0.3 * k * k * lv, 3200 + 2000 * A.rnd(), 0.04 + 0.05 * k, 'highpass', 0.7, dest, t);       // (the treble grows faster than the thump: a hard crash is brighter)
    }

    glass(t, k, dest, lv = 1) {
        const A = this.A;
        k *= lv;
        const faint = dest && dest.nhVoice && dest.nhVoice.g < 0.12;
        const n = faint ? 3 + Math.floor(3 * k) : 6 + Math.floor(10 * k);
        for (let j = 0; j < n; j++) {
            const at = t + 0.45 * Math.pow(A.rnd(), 1.6);
            this.ping(at, 2600 + 6500 * A.rnd(), 0.05 * k * (0.4 + 0.6 * A.rnd()), 0.03 + 0.07 * A.rnd(), dest);
        }
        A.burst(0.16 * k, 5200, 0.3, 'highpass', 0.7, dest, t);
    }

    // A pane breaking (game/glass.js). kind: 'tempered' (a crack, then a hiss of thousands of
    // small cubes pouring and pattering down), 'laminated' (a dull crunch and a crackle, nothing
    // falls), 'plate' (a big pane: a crash with weight, then heavy shards ringing as they hit the
    // pavement over a second). k: 0..1, how big; near: 0..1 with distance.
    shatter(t, kind, k, near, dest) {
        const A = this.A, v = Math.max(0.05, near) * (0.5 + 0.5 * k);
        // the break itself: a sharp, bright crack
        A.burst(0.5 * v, 2400 + 1200 * A.rnd(), 0.03, 'bandpass', 1.4, dest, t);
        this.ping(t, 4200 + 1500 * A.rnd(), 0.09 * v, 0.03, dest);
        if (kind === 'laminated') {
            A.burst(0.45 * v, 900, 0.12, 'lowpass', 0.8, dest, t + 0.005);
            for (let j = 0; j < 9; j++) A.burst(0.12 * v, 1800 + 2600 * A.rnd(), 0.015, 'bandpass', 2.5, dest, t + 0.02 + 0.35 * A.rnd());
            return;
        }
        if (kind === 'plate') {
            this.ping(t, 180 + 60 * A.rnd(), 0.35 * v, 0.18, dest, 0.7);
            A.burst(0.6 * v, 1400, 0.25, 'bandpass', 0.8, dest, t + 0.004);
        }
        // the pour: a noise hiss in the high range that dies over half a second
        A.burst((kind === 'tempered' ? 0.32 : 0.22) * v, 6000, kind === 'tempered' ? 0.55 : 0.35, 'highpass', 0.6, dest, t + 0.01);
        // the pieces landing: tinkles, many and small for cubes, fewer and lower and longer for shards
        const n = kind === 'tempered' ? 26 : 16, span = kind === 'tempered' ? 0.7 : 1.1;
        for (let j = 0; j < n; j++) {
            const at = t + 0.08 + span * Math.pow(A.rnd(), 1.3);
            const f = kind === 'tempered' ? 3800 + 6000 * A.rnd() : 1700 + 4200 * A.rnd();
            this.ping(at, f, (kind === 'tempered' ? 0.035 : 0.06) * v * (0.4 + 0.6 * A.rnd()), kind === 'tempered' ? 0.02 + 0.03 * A.rnd() : 0.05 + 0.12 * A.rnd(), dest);
        }
    }
    // a bullet through glass that holds: a hard tick and a short craze
    glassCrack(t, near, dest) {
        const A = this.A, v = Math.max(0.05, near);
        A.burst(0.35 * v, 3600, 0.02, 'bandpass', 2, dest, t);
        this.ping(t, 5200 + 1500 * A.rnd(), 0.06 * v, 0.025, dest);
        for (let j = 0; j < 4; j++) A.burst(0.06 * v, 2500 + 3000 * A.rnd(), 0.01, 'bandpass', 3, dest, t + 0.01 + 0.06 * A.rnd());
    }

    // A crash. strength: closing speed in m/s; own: the player's own car; mat: what it met.
    // The level follows the energy (speed squared, so a 5 m/s tap is far quieter than 20), the
    // thump gets lower with the mass behind it, the crumple and the glass need speed.
    //   car:  panels folding (the metal rings, a crumple, glass when hard)
    //   wall: a car into masonry: a heavier thump, a dry crack and falling rubble
    //   water: a splash
    impact(strength, own, dest, mat = 'car') {
        const A = this.A, t = A.now() + 0.001, out = dest || A.sfx;
        const k = Math.min(1, Math.pow(strength / 27, 1.2)) * (own || dest ? 1 : 0.6);
        if (k < 0.02) return;
        if (mat === 'water') {
            A.burst(0.5 * k, 900, 0.35 + 0.3 * k, 'bandpass', 0.6, out, t);
            A.burst(0.3 * k, 4000, 0.25, 'highpass', 0.7, out, t);
            this.ping(t, 90, 0.5 * k, 0.3, out, 0.5);
            return;
        }
        const wall = mat === 'wall', L = CRASH_LEVEL;
        // the thump of the mass behind it (lower, longer, the harder it is)
        this.ping(t, (wall ? 46 + 14 * A.rnd() : 62 + 26 * A.rnd()) - 14 * k, (wall ? 1.25 : 1.1) * k * L, 0.28 + 0.25 * k, out, 0.55);
        A.burst(0.8 * k * L, wall ? 130 : 170, 0.14 + 0.12 * k, 'lowpass', 0.8, out, t);
        this.metal(t, wall ? 0.7 * k : k, out, wall ? 190 : 150, L);
        if (wall) {
            // the dry crack of brick and concrete, then rubble pattering down
            A.burst(0.55 * k * L, 1100, 0.05 + 0.04 * k, 'bandpass', 0.9, out, t);
            const n = 3 + Math.floor(7 * k);
            for (let j = 0; j < n; j++) A.burst(0.12 * k * L, 700 + 2200 * A.rnd(), 0.02 + 0.03 * A.rnd(), 'bandpass', 1.5, out, t + 0.08 + 0.7 * Math.pow(A.rnd(), 1.4));
        } else {
            // the crumple: a longer grinding of folding metal under the hit
            A.burst(0.35 * k * L, 420 + 300 * A.rnd(), 0.18 + 0.2 * k, 'bandpass', 0.9, out, t + 0.01);
        }
        // (round 30) plastic trim and clips snapping: a bright crackle that grows with the square of the energy,
        // so that a parking knock is a dull bump and a real crash bites
        for (let j = 0; j < 1 + Math.floor(4 * k); j++) A.burst(0.9 * k * k * L, 3500 + 3000 * A.rnd(), 0.015 + 0.03 * k, 'highpass', 0.8, out, t + 0.003 + 0.06 * j * A.rnd());
        if (k > 0.5) this.glass(t + 0.02, (k - 0.4) / 0.6, out, L);
        // small parts rattling down after a hard one
        if (k > 0.45) for (let j = 0; j < 3 + Math.floor(4 * k); j++) this.ping(t + 0.15 + 0.6 * Math.pow(A.rnd(), 1.3), 500 + 1800 * A.rnd(), 0.04 * k * L, 0.04 + 0.05 * A.rnd(), out);
    }

    // Street furniture goes over. (round 30) What it is made of decides the sound (audio/materials.js):
    //   metal    a lamp post, a hydrant, a mail box: a low clang that rings on (cast iron rings longer)
    //   plastic  a bin, a cone, a barrier: a hollow, short bonk and a rattle as it tumbles, no ring at all
    //   wood     a bench, a cafe table, a crate of fruit: a dry crack and splinters
    //   glass    a bus shelter, a phone box: the frame's clang and its pane shattering
    //   stone    a planter, a bollard: a dead thud and grit, the car takes the hit
    // Without a material it is the old sound: light things clang, heavy ones thud and ring low.
    knock(mass, dest, mat) {
        const A = this.A, t = A.now() + 0.001, out = dest || A.sfx;
        const k = Math.min(1, mass / 150);
        this.knocks = (this.knocks || 0) + 1;
        if (mat === 'plastic') {
            // a hollow body: one low-mid resonance that dies at once, and the thing bouncing away
            this.ping(t, 190 + 120 * A.rnd(), 0.32, 0.07, out, 0.8);
            A.burst(0.4, 700 + 400 * A.rnd(), 0.05, 'bandpass', 1.6, out, t);
            for (let j = 0; j < 3; j++) { const at = t + 0.12 + 0.22 * j + 0.08 * A.rnd(); this.ping(at, 240 + 160 * A.rnd(), 0.12 / (1 + j), 0.05, out, 0.85); A.burst(0.12 / (1 + j), 1200, 0.03, 'bandpass', 1.4, out, at); }
            return;
        }
        if (mat === 'wood') {
            // a plank's own hollow modes (a "tok", no ring), the dry crack as it breaks, splinters
            A.burst(0.6, 1500 + 700 * A.rnd(), 0.035, 'bandpass', 1.1, out, t);             // the crack
            this.ping(t, 260 + 50 * A.rnd(), 0.3, 0.07, out, 0.9);                            // the plank's first mode
            this.ping(t, 690 + 120 * A.rnd(), 0.16, 0.05, out, 0.95);                         // and its second
            for (let j = 0; j < 7; j++) A.burst(0.12 + 0.1 * A.rnd(), 2200 + 2600 * A.rnd(), 0.012 + 0.015 * A.rnd(), 'bandpass', 2.2, out, t + 0.02 + 0.3 * Math.pow(A.rnd(), 1.3));      // splinters
            for (let j = 0; j < 2; j++) this.ping(t + 0.22 + 0.15 * j + 0.06 * A.rnd(), 300 + 200 * A.rnd(), 0.1 / (1 + j), 0.05, out, 0.9);       // the pieces land
            return;
        }
        if (mat === 'stone') {
            // a dead weight: a deep thud with no ring, the crunch of concrete and grit spilling
            this.ping(t, 50 + 12 * A.rnd(), 0.8, 0.2, out, 0.55);
            A.burst(0.6, 180, 0.14, 'lowpass', 0.8, out, t);
            A.burst(0.3, 900, 0.16, 'lowpass', 0.7, out, t + 0.01);                          // the crunch
            for (let j = 0; j < 12; j++) A.burst(0.06, 600 + 1400 * A.rnd(), 0.025, 'bandpass', 1.6, out, t + 0.05 + 0.6 * Math.pow(A.rnd(), 1.2));      // grit (concrete is dull: no highs)
            return;
        }
        if (mat === 'metal' || mat === 'glass') {
            // a post or a frame: the low clang of a long piece of steel, ringing for longer the heavier it is
            this.ping(t, 70 + 50 * (1 - k), 0.35 + 0.25 * k, 0.2, out, 0.6);
            this.metal(t, 0.45 + 0.35 * k, out, 360 - 200 * k);
            // the long ring of the post (two of its bending modes, rings on for a second or two)
            this.ping(t + 0.004, 610 + 200 * A.rnd(), 0.08 + 0.05 * k, 2.2 + 1.6 * k, out, 0.997);
            this.ping(t + 0.004, 1630 + 300 * A.rnd(), 0.035 + 0.02 * k, 1.4 + 0.8 * k, out, 0.998);
            if (mat === 'glass') this.shatter(t + 0.015, 'tempered', 0.8, 1, out);
            return;
        }
        this.ping(t, 80 + 60 * (1 - k), 0.3 + 0.25 * k, 0.16, out, 0.6);
        this.metal(t, 0.3 + 0.3 * k, out, 520 - 300 * k);
    }

    // Something soft against the bodywork.
    thud(dest) {
        const A = this.A, t = A.now() + 0.001, out = dest || A.sfx;
        this.ping(t, 85, 0.5, 0.2, out, 0.5);
        A.burst(0.3, 320, 0.12, 'lowpass', 0.7, out, t);
    }

    // An explosion (k: 1 for a car, 2 for a petrol tanker): the blast front's sharp crack, the
    // sub-bass thump of the overpressure (it is felt as much as heard), a body of low noise,
    // a rumble that rolls on as the sound comes back off the ground and the buildings, and
    // debris coming down for a second or two (heavy pieces thud, light ones tick). dist: how far
    // away it is, for the detail (a far one is only the low end, the voice takes the rest).
    explosion(k, dest, dist = 0) {
        const A = this.A, t = A.now() + 0.001, out = dest || A.sfx;
        const faint = dest && dest.nhVoice && dest.nhVoice.g < 0.12;
        A.burst(0.9 * k, 2400, 0.09, 'bandpass', 0.5, out, t);
        A.burst(0.7 * k, 6000, 0.05, 'highpass', 0.7, out, t);
        this.ping(t, 58, 1.35 * k, 1.0, out, 0.45);          // the overpressure: down from 58 to 26 Hz
        this.ping(t + 0.004, 105, 0.5 * k, 0.45, out, 0.55);
        A.burst(1.1 * k, 120, 1.1, 'lowpass', 0.7, out, t + 0.005);
        A.burst(0.5 * k, 400, 1.6, 'lowpass', 0.5, out, t + 0.02);
        // the rumble: it rolls (three more lumps of low noise, each darker and longer)
        for (let j = 0; j < (faint ? 2 : 4); j++) A.burst(0.42 * k / (1 + 0.5 * j), 210 - 35 * j, 1.6 + 0.9 * j, 'lowpass', 0.6, out, t + 0.22 + 0.4 * j * (0.7 + 0.6 * A.rnd()));
        // debris: the heavy pieces come down first and thud, the light ones tick for longer
        const n = faint ? 4 : 8 + Math.round(8 * Math.min(2, k));
        for (let j = 0; j < n; j++) {
            const at = t + 0.3 + 2.3 * Math.pow(A.rnd(), 1.5);
            if (A.rnd() < 0.35) { this.ping(at, 70 + 140 * A.rnd(), 0.2 * k * (0.5 + A.rnd()), 0.12, out, 0.6); A.burst(0.12 * k, 500 + 400 * A.rnd(), 0.08, 'lowpass', 0.8, out, at); }
            else if (A.rnd() < 0.5) this.ping(at, 700 + 1800 * A.rnd(), 0.07 * k * (0.4 + A.rnd()), 0.05 + 0.08 * A.rnd(), out, 0.97);
            else A.burst(0.1 + 0.1 * A.rnd(), 900 + 1500 * A.rnd(), 0.05, 'bandpass', 1, out, at);
        }
    }
    // The pressure wave reaching the listener (dist metres away, when the sound does): what
    // is playing ducks, and for a close one the ears ring (a high thin tone, fading over
    // four seconds) while the world is muffled for a moment.
    shock(k, dist) {
        const A = this.A, near = Math.max(0, 1 - dist / (70 * Math.sqrt(k)));
        if (near <= 0.02) return;
        const arrive = A.now() + dist / 343;
        A.duckAt(arrive, Math.min(1, 0.9 * near + 0.1), 0.25 + 0.7 * near);
        if (near > 0.4 && k >= 0.7) {
            const r = A.ctx.createOscillator(); r.frequency.value = 4100 + 300 * A.rnd();
            const g = A.ctx.createGain();
            g.gain.setValueAtTime(0, arrive); g.gain.linearRampToValueAtTime(0.028 * near, arrive + 0.08); g.gain.setTargetAtTime(0, arrive + 0.5, 1.1 + 0.6 * near);
            r.connect(g).connect(A.dry);
            r.start(arrive); r.stop(arrive + 7);
            A.track(r, g, null, arrive + 7);
        }
    }

    // Sparks off a wire or a grinder: a dry crackle of tiny clicks with a hiss under it.
    sparks(k, dest) {
        const A = this.A, t = A.now() + 0.001, out = dest || A.sfx;
        A.burst(0.08 * k, 5200, 0.18, 'highpass', 0.7, out, t);
        const n = 5 + Math.floor(6 * k);
        for (let j = 0; j < n; j++) A.burst((0.12 + 0.2 * A.rnd()) * k, 2500 + 5000 * A.rnd(), 0.004 + 0.006 * A.rnd(), 'bandpass', 2.5, out, t + 0.25 * Math.pow(A.rnd(), 1.4));
        this.ping(t, 120, 0.06 * k, 0.05, out);          // the buzz of the arc
    }

    // A gear change: the clutch's clunk through the floor, and on a tuned car a crack
    // from the exhaust as the throttle comes back.
    shift(up, pop) {
        const A = this.A, t = A.now() + 0.001;
        this.shifts = (this.shifts || 0) + 1;
        A.burst(0.05, 380, 0.04, 'bandpass', 1.4, A.veh, t);
        this.ping(t, up ? 140 : 120, 0.045, 0.05, A.veh, 0.8);
        if (pop > 0) {
            A.burst(0.25 * pop, 900, 0.05, 'bandpass', 0.8, A.veh, t + 0.06);
            this.ping(t + 0.06, 70, 0.3 * pop, 0.07, A.veh, 0.6);
        }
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

    // The suspension: a jolt through the wheels (k small), a landing (k near 1: the front, then the
    // back axle, and a clunk of the bump stops).
    thump(k) {
        const A = this.A, t = A.now() + 0.001;
        this.ping(t, 68 + 22 * A.rnd(), 0.5 * k, 0.15 + 0.12 * k, A.veh, 0.6);
        A.burst(0.25 * k, 260, 0.1, 'lowpass', 0.7, A.veh, t);
        if (k > 0.45) { this.ping(t + 0.07, 95 + 20 * A.rnd(), 0.25 * k, 0.12, A.veh, 0.6); A.burst(0.12 * k, 900, 0.05, 'bandpass', 1, A.veh, t + 0.01); }
    }

    // A turbo letting go of its pressure.
    blowoff(k) {
        const A = this.A, ctx = A.ctx, t = A.now() + 0.001;
        this.blowoffs = (this.blowoffs || 0) + 1;
        const s = ctx.createBufferSource(); s.buffer = A.noiseBuf;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
        f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(1300, t + 0.3);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1 * k, t + 0.015); g.gain.setTargetAtTime(0, t + 0.03, 0.09);
        s.connect(f).connect(g).connect(A.veh);
        s.start(t, 0.3); s.stop(t + 0.6);
        A.track(s, g, null, t + 0.6);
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
        s.connect(f).connect(g).connect(p).connect(A.outside);
        s.start(t, 0.5); s.stop(t + dur + 0.05);
        A.track(s, p, null, t + dur + 0.05);
    }

    // A horn: two reeds a third apart that speak a little flat and settle.
    horn(t, gain, dur, pan = 0, freq = 420, lowpass = 9000, dest = null) {
        const A = this.A, ctx = A.ctx;
        t += A.dly(dest);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lowpass;
        const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 2300; body.Q.value = 0.9; body.gain.value = 8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(gain, t, 0.012); g.gain.setTargetAtTime(0, t + dur, 0.03);
        // in the world: through a voice of the spatial pool; far off and placed by hand: a panner
        const p = dest ? g : A.pan(pan);
        body.connect(lp).connect(g);
        if (!dest) g.connect(p).connect(A.outside); else g.connect(dest);
        const end = t + dur + 0.25;
        for (const k of [1, 1.228]) {
            const o = ctx.createOscillator(); o.setPeriodicWave(this.reed); o.frequency.value = freq * k;
            o.detune.setValueAtTime(-50, t); o.detune.setTargetAtTime(0, t, 0.03);
            o.connect(body); o.start(t); o.stop(end);
            if (k === 1) A.track(o, p, dest, end); else o.onended = () => o.disconnect();
        }
    }
    // A car's horn in the street; dest: the voice it sounds from (none: placed by pan).
    toot(k, pan = 0, dest = null) {
        const A = this.A;
        // (from a voice the distance is already in the voice's level)
        this.horn(A.now() + 0.001, dest ? 0.06 : 0.05 * k, 0.22 + 0.3 * A.rnd(), pan, 360 + 110 * A.rnd(), dest ? 9000 : 1500 + 6000 * k, dest);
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
            A.track(o, g, null, t + at + dur + 0.5);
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
