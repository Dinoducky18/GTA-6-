// The living sounds: footsteps (the player's and the nearest people's, by what they
// walk on), people's voices (a scream or a shout when they run from something), birds
// by day in the trees and gulls over the shore, and the calls other pieces ask for
// (game.audio.animal('dog', x, y, z), game.audio.voice('scream', x, y, z)). Every one of
// them is a one-shot of the spatial pool, from where it happens.
//
// Voices are a buzz (a sawtooth at the pitch of a voice, with a contour and a wobble)
// through three formant bands, which is what makes a vowel; footsteps are a heel's thump
// and a scuff whose colour depends on the ground.

const VOWELS = { ah: [780, 1200, 2600], ee: [400, 2200, 2950], oh: [520, 900, 2500], ae: [700, 1700, 2600] };
const STEP_GAIN = 0.55;

import { MINI } from '../core/edition.js';
export class Life {
    constructor(A) {
        this.A = A;
        this.birdT = 3; this.gullT = 6; this.voiceT = 0; this.scanT = 0;
        this.walkers = [];          // the nearest people, whose steps are heard
        this.fled = new WeakMap();  // what each person was doing last time we looked
        this.lastPhase = 0;
    }

    quiet() { this.walkers.length = 0; }

    // The ground at a place: asphalt, grass, sand, wood (indoors), with wet for rain.
    surfaceAt(game, x, z, y) {
        if (this.A.spaces.indoor) return 'wood';
        const plan = game.world.plan;
        const nr = plan && plan.nearestRoad ? plan.nearestRoad(x, z, 14) : null;
        if (nr && nr.dist < 11) return 'asphalt';
        if ((plan && plan.heightAt ? plan.heightAt(x, z) : y) < 2.4) return 'sand';
        return 'grass';
    }

    update(dt, game, v) {
        const A = this.A, P = game.playerPos(), w = game.world.weather || {};
        const wet = w.wet || 0;
        // ---- the player's own feet
        const pl = game.player;
        if (!v && pl && pl.onGround !== false && pl.speed > 0.4 && pl.phase !== undefined) {
            const a = Math.floor(this.lastPhase / Math.PI), b = Math.floor(pl.phase / Math.PI);
            if (b !== a) {
                if (!this.surfT || this.surfT <= 0) { this.surf = this.surfaceAt(game, P.x, P.z, P.y); this.surfT = 0.5; }
                this.step(P.x, P.y + 0.05, P.z, this.surf, Math.min(1.3, 0.55 + pl.speed / 6), wet);
            }
            this.surfT -= dt;
        }
        if (pl) this.lastPhase = pl.phase || 0;
        // ---- the people about: the nearest few walking are heard, and some cry out
        const peds = game.peds && game.peds.list;
        this.scanT -= dt;
        if (peds && this.scanT <= 0) {
            this.scanT = 0.25;
            const L = A.space.L, near = this.walkers; near.length = 0;
            for (let i = 0; i < peds.length; i++) {
                const p = peds[i], d2 = (p.x - L.x) ** 2 + (p.z - L.z) ** 2;
                if (d2 < (p.mode === 'flee' ? 28 * 28 : 16 * 16) && (p.mode === 'walk' || p.mode === 'flee') && (p.cur || p.speed) > 0.3) near.push(p);
                // a scream or a shout as someone starts to run
                const was = this.fled.get(p);
                if (p.mode !== was) {
                    this.fled.set(p, p.mode);
                    if (p.mode === 'flee' && was && d2 < 70 * 70 && this.voiceT <= 0 && A.rnd() < 0.4) {
                        this.voiceT = 0.5;
                        this.voice(A.rnd() < 0.6 ? 'scream' : 'shout', p.x, (p.y || 0) + 1.6, p.z, p.slot);
                    }
                }
            }
            near.sort((a, b) => ((a.x - L.x) ** 2 + (a.z - L.z) ** 2) - ((b.x - L.x) ** 2 + (b.z - L.z) ** 2));
            // (round 11: when people run, more of their feet are heard: up to six, the runners first)
            const runners = near.reduce((n, p) => n + (p.mode === 'flee' ? 1 : 0), 0);
            if (runners) near.sort((a, b) => (b.mode === 'flee') - (a.mode === 'flee'));
            if (near.length > (runners ? 6 : 3)) near.length = runners ? 6 : 3;
        }
        this.voiceT -= dt;
        for (const p of this.walkers) {
            const was = p.nhStep === undefined ? p.phase : p.nhStep;
            if (Math.floor(was / Math.PI) !== Math.floor(p.phase / Math.PI)) this.step(p.x, (p.y || 0) + 0.05, p.z, 'asphalt', p.mode === 'flee' ? 0.9 : 0.5, wet);
            p.nhStep = p.phase;
        }
        // ---- birds in the trees by day, gulls over the shore, an owl at night
        const amb = A.ambience, day = 1 - amb.night, rain = w.rain || 0;
        const leafy = Math.max(amb.nature, 0.35 * (1 - amb.urban));
        if (!A.spaces.indoor && rain < 0.3 && !MINI) {      // (round 15: no birds or gulls in the Mini edition)
            this.birdT -= dt * (day > 0.5 ? leafy : amb.night * amb.nature * 0.08);
            if (this.birdT <= 0) {
                this.birdT = 1.5 + 5 * A.rnd();
                const [x, y, z] = this.around(14, 45, 5 + 6 * A.rnd());
                this.animal(day > 0.5 ? 'bird' : 'owl', x, y, z);
            }
            this.gullT -= dt * Math.max(amb.coast * day, (amb.mix ? amb.mix.gulls : 0) * 1.5);      // (round 11: the place's gulls too: the beach, the Keys, the docks)
            if (this.gullT <= 0) {
                this.gullT = 4 + 9 * A.rnd();
                const [x, y, z] = this.around(25, 70, 12 + 10 * A.rnd());
                this.animal('gull', x, y, z);
            }
        }
    }

    // a random point round the listener
    around(r0, r1, h) {
        const A = this.A, L = A.space.L, a = A.rnd() * Math.PI * 2, r = r0 + (r1 - r0) * A.rnd();
        return [L.x + Math.cos(a) * r, L.y + h, L.z + Math.sin(a) * r];
    }

    // A footstep at a place. k: how hard (a run is harder than a walk).
    step(x, y, z, surface = 'asphalt', k = 1, wet = 0) {
        const A = this.A, d = A.space.shot(x, y, z, 'step', 0.3 * k);
        if (!d) return;
        const t = A.now() + 0.001, g = STEP_GAIN * k * (0.85 + 0.3 * A.rnd());
        if (surface === 'grass') {
            A.burst(0.16 * g, 3600 + 1500 * A.rnd(), 0.09, 'highpass', 0.7, d, t);
            A.burst(0.12 * g, 500, 0.06, 'lowpass', 0.7, d, t);
        } else if (surface === 'sand') {
            A.burst(0.16 * g, 1300 + 400 * A.rnd(), 0.08, 'bandpass', 0.6, d, t);
            A.burst(0.07 * g, 3200, 0.07, 'highpass', 0.7, d, t + 0.015);
        } else if (surface === 'wood') {
            A.shots.ping(t, 150 + 40 * A.rnd(), 0.3 * g, 0.08, d, 0.8);
            A.burst(0.16 * g, 1100, 0.04, 'bandpass', 1, d, t);
        } else if (surface === 'gravel') {
            // loose stones: a crunch of small knocks that spreads over the footfall
            for (let i = 0; i < 5; i++) A.burst(0.07 * g, 1800 + 1800 * A.rnd(), 0.012 + 0.01 * A.rnd(), 'bandpass', 2, d, t + 0.05 * A.rnd());
            A.burst(0.1 * g, 700, 0.06, 'lowpass', 0.7, d, t);
        } else if (surface === 'metal') {
            A.shots.ping(t, 380 + 60 * A.rnd(), 0.2 * g, 0.12, d, 0.95); A.shots.ping(t, 1150 + 200 * A.rnd(), 0.08 * g, 0.07, d);
            A.burst(0.16 * g, 2400, 0.03, 'bandpass', 1.5, d, t);
        } else {
            // a hard street: a walker's heel lands first (a thump, a tick) and the toe scuffs after it;
            // a runner lands on the ball of the foot, harder, brighter and shorter, with no scuff
            const run = k > 0.9;
            A.shots.ping(t, (run ? 118 : 100) + 30 * A.rnd(), 0.28 * g, run ? 0.04 : 0.05, d, 0.7);
            A.burst(0.2 * g, 2000 + 800 * A.rnd() + (run ? 700 : 0), run ? 0.028 : 0.035, 'bandpass', 1.2, d, t);
            if (run) A.burst(0.08 * g, 3400, 0.03, 'highpass', 0.7, d, t + 0.012);
            else A.burst(0.06 * g, 5200, 0.05, 'highpass', 0.7, d, t + 0.045);          // the toe's scuff
        }
        if (wet > 0.3 && surface !== 'wood') A.burst(0.1 * g * wet, 3800, 0.12, 'bandpass', 0.5, d, t + 0.01);
    }

    // A voice: scream, shout or hey. who: a number that keeps one person's voice the same.
    voice(kind, x, y, z, who) {
        const A = this.A;
        const d = A.space.shot(x, y, z, 'voice', kind === 'scream' ? 1 : 0.7);
        if (!d) return;
        const r = who === undefined ? A.rnd() : ((who * 0.618034) % 1);
        const high = r > 0.45, f0 = (high ? 215 : 120) * (0.9 + 0.25 * ((r * 7.3) % 1));
        const t = A.now() + 0.01;
        if (kind === 'hey') { this.syllable(t, f0 * 1.35, 0.22, VOWELS.ae, 0.22, 1.1, d); return; }
        if (kind === 'shout') { this.syllable(t, f0 * 1.5, 0.38, VOWELS.oh, 0.26, 0.9, d); this.syllable(t + 0.45, f0 * 1.4, 0.3, VOWELS.ah, 0.2, 0.85, d); return; }
        // a scream: high, long, rising then falling, with a wild wobble
        const dur = 0.7 + 0.5 * A.rnd();
        this.syllable(t, f0 * 2.1, dur, high ? VOWELS.ee : VOWELS.ah, 0.3, 1.18, d, 18);
    }
    // One syllable: buzz -> three formants -> envelope. bend: how far the pitch rises.
    syllable(t, f, dur, vowel, gain, bend, dest, wob = 8) {
        const A = this.A, ctx = A.ctx;
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * 0.92, t);
        o.frequency.linearRampToValueAtTime(f * bend, t + dur * 0.35);
        o.frequency.exponentialRampToValueAtTime(f * 0.78, t + dur);
        const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5 + 2 * A.rnd();
        const lg = ctx.createGain(); lg.gain.value = wob * 3;
        lfo.connect(lg).connect(o.detune);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(gain, t + 0.04);
        env.gain.setTargetAtTime(gain * 0.75, t + 0.04, dur * 0.4); env.gain.setTargetAtTime(0, t + dur * 0.85, 0.05);
        const fg = [1, 0.55, 0.3];
        for (let i = 0; i < 3; i++) {
            const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = vowel[i]; bp.Q.value = 5 + 3 * i;
            const g = ctx.createGain(); g.gain.value = fg[i] * (2 + i);
            o.connect(bp).connect(g).connect(env);
        }
        env.connect(dest);
        const end = t + dur + 0.3;
        o.start(t); lfo.start(t); o.stop(end); lfo.stop(end);
        A.track(o, env, dest, end);
        lfo.onended = () => lfo.disconnect();
        // breath on it
        A.burst(gain * 0.15, vowel[1], dur * 0.6, 'bandpass', 1.5, dest, t);
    }

    // An animal's call at a place.
    animal(kind, x, y, z) {
        const A = this.A, d = A.space.shot(x, y, z, 'animal', kind === 'dog' || kind === 'cow' ? 0.8 : 0.4);
        if (!d) return;
        let t = A.now() + 0.01;
        if (kind === 'bird') {
            // a little song: a few quick whistles that sweep up or down
            const n = 3 + Math.floor(A.rnd() * 6), base = 2600 + 2400 * A.rnd();
            for (let i = 0; i < n; i++) {
                const len = 0.04 + 0.08 * A.rnd(), f = base * (0.8 + 0.5 * A.rnd());
                A.tone(f, 0.05 + 0.04 * A.rnd(), len, 'sine', A.rnd() < 0.5 ? 1.35 : 0.72, d, t);
                t += len + 0.02 + 0.07 * A.rnd();
            }
        } else if (kind === 'gull') {
            const n = 2 + Math.floor(A.rnd() * 3);
            for (let i = 0; i < n; i++) { A.tone(1500 + 300 * A.rnd(), 0.06, 0.28, 'triangle', 0.62, d, t); A.burst(0.02, 2400, 0.2, 'bandpass', 3, d, t); t += 0.32 + 0.1 * A.rnd(); }
        } else if (kind === 'dog') {
            const n = 1 + Math.floor(A.rnd() * 3);
            for (let i = 0; i < n; i++) { this.syllable(t, 340 + 60 * A.rnd(), 0.13, VOWELS.ah, 0.35, 1.25, d, 4); A.burst(0.2, 900, 0.07, 'bandpass', 1.5, d, t); t += 0.28 + 0.15 * A.rnd(); }
        } else if (kind === 'cow') {
            this.syllable(t, 110, 1.3, VOWELS.oh, 0.3, 1.08, d, 3);
        } else if (kind === 'cat') {
            this.syllable(t, 560, 0.6, VOWELS.ee, 0.18, 1.3, d, 10);
        } else if (kind === 'crow') {
            for (let i = 0; i < 3; i++) { this.syllable(t, 700, 0.16, VOWELS.ae, 0.2, 0.9, d, 30); t += 0.3; }
        } else if (kind === 'owl') {
            A.tone(390, 0.07, 0.45, 'sine', 0.94, d, t); A.tone(380, 0.06, 0.7, 'sine', 0.9, d, t + 0.65);
        } else A.tone(2000, 0.05, 0.1, 'sine', 1.2, d, t);
    }
}
