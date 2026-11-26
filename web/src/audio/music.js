// The score: music that is not the radio. Two cues, both written by the code as it plays
// (no audio files, no tune of anyone else's: the progressions are common minor-key moves,
// the melodies are drawn from the scale by a seeded random walk):
//   menu    the title screen: a lo-fi hip-hop beat (82 bpm, A minor): a dusty kick and snare
//           with swung hats and a little crackle, Rhodes-like seventh chords, a walking sub
//           bass, bells; a tune comes in on the second phrase
//   play    in play: silent while nothing is happening; a tension bed during a mission;
//           rising with the wanted level through a pulse (an 808-style sub that slides), trap
//           hats with rolls and triplet bursts, kick and a clap on the third beat (half time),
//           an arpeggio of bells, synth stabs and a lead (E minor, 140 bpm), and falling off
//           slowly once the police have lost you
//
// How it stays cheap and clean when frames are slow:
// - every instrument is a few long-lived oscillators or a looped noise, made once; a
//   note is only automation on their frequency and gain (no node is made per note, no
//   graph change per frame);
// - the notes are scheduled LOOK seconds ahead of the clock, so a frame of 60 ms (17
//   fps) or a stall of most of a second never leaves a gap; a longer stall skips the steps it
//   missed instead of playing them all at once;
// - intensity changes move layer gains with setTargetAtTime (no steps, no clicks);
// - when the score is silent its bus is taken off the output, so its oscillators cost
//   the audio thread nothing (the browser does not render what nothing listens to).
//
// Volume: the Music volume setting (settings.music), the same as the radio's. The bus
// goes past the master gain (like the menu clicks) so that the menu theme is heard on
// the title screen, where the world is muted.

import { rng32 } from './dsp.js';

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const LOOK = 1.0;                 // seconds scheduled ahead
const MINOR = [0, 2, 3, 5, 7, 8, 10];
// chords as [root offset in the key, third, fifth] in semitones from the key's root
const CH = { i: [0, 3, 7], iv: [5, 8, 12], v: [7, 10, 14], V: [7, 11, 14], VI: [8, 12, 15], III: [3, 7, 10], VII: [10, 14, 17], ii0: [2, 5, 8] };
const CUES = {
    menu: { bpm: 82, key: 57, seed: 31, phrases: [['i', 'iv', 'VII', 'III'], ['VI', 'VII', 'i', 'i'], ['i', 'v', 'VI', 'VII'], ['iv', 'III', 'VI', 'v']] },
    play: { bpm: 140, key: 52, seed: 77, phrases: [['i', 'i', 'VI', 'VII'], ['i', 'VI', 'III', 'VII'], ['VI', 'VII', 'i', 'i'], ['i', 'iv', 'VI', 'V']] },
};
// the menu's chords have sevenths (a fourth note), as a record of jazz chords sampled for a beat would
const CH7 = { i: [0, 3, 7, 10], iv: [5, 8, 12, 15], v: [7, 10, 14, 17], VI: [8, 12, 15, 19], III: [3, 7, 10, 14], VII: [10, 14, 17, 20] };
// kick patterns of the play cue (half time: the clap is on the third beat)
const KICKS = ['x..x..x...x.....', 'x.....x..x.x....', 'x..x......x..x..', 'x.x...x..g.x..x.'];
// what the play cue's intensity (0..1) brings in, layer by layer: [threshold, full at]
const UP = [0, 1, 2, 1], BELLS = [0, 1, 2, 1, 2, 0, 1, 2];
const LAYERS = { pad: [0.04, 0.2], pulse: [0.22, 0.35], hats: [0.3, 0.42], drums: [0.45, 0.58], ost: [0.6, 0.72], brass: [0.74, 0.86], lead: [0.86, 0.96] };

// A mono instrument that never stops: oscillators -> lowpass -> envelope -> layer gain.
class Synth {
    constructor(M, dest, o) {
        const ctx = M.ctx;
        this.M = M;
        this.o = o;
        this.f = ctx.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = o.cut; this.f.Q.value = o.q || 0.7;
        this.env = ctx.createGain(); this.env.gain.value = 0;
        this.out = ctx.createGain(); this.out.gain.value = 0;
        this.oscs = [];
        for (const d of o.detune || [0]) {
            const s = ctx.createOscillator(); s.type = o.type; s.detune.value = d; s.frequency.value = 220;
            s.connect(this.f); s.start();
            this.oscs.push(s);
        }
        this.f.connect(this.env).connect(this.out).connect(dest);
    }
    setType(type) { if (this.o.type !== type) { this.o.type = type; for (const s of this.oscs) s.type = type; } }
    // A note that starts at n0 and glides to n1 in dur seconds (an 808's slide).
    slide(t, n0, n1, dur, len, v = 1) {
        const o = this.o, f0 = midi(n0), f1 = midi(n1), peak = (o.peak || 0.2) * v;
        for (const s of this.oscs) { s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + dur); }
        const g = this.env.gain;
        g.setTargetAtTime(peak, t, o.atk || 0.004);
        g.setTargetAtTime(0, t + len, o.rel || 0.05);
    }
    // A note at t of dur seconds; v 0..1. Notes on one instrument never overlap (the
    // caller keeps dur short of the next note), so the envelope's events stay in order.
    note(t, n, dur, v = 1, oct = 0) {
        const o = this.o, f = midi(n + 12 * oct), peak = (o.peak || 0.2) * v;
        for (const s of this.oscs) s.frequency.setTargetAtTime(f, t, o.glide || 0.004);
        const g = this.env.gain;
        g.setTargetAtTime(peak, t, o.atk || 0.004);
        if (o.sus !== undefined) g.setTargetAtTime(peak * o.sus, t + (o.atk || 0.004) * 4, o.dec || 0.1);
        g.setTargetAtTime(0, t + dur, o.rel || 0.05);
        if (o.fenv) { const c = this.f.frequency; c.setTargetAtTime(o.cut * o.fenv, t, 0.004); c.setTargetAtTime(o.cut, t + 0.012, o.fdec || 0.08); }
    }
}

// A chord instrument: three oscillators (one per chord tone) that glide to new chords,
// always sounding; its layer gain fades it.
class Pad {
    constructor(M, dest, type, cut, level) {
        const ctx = M.ctx;
        this.f = ctx.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = cut; this.f.Q.value = 0.6;
        this.out = ctx.createGain(); this.out.gain.value = 0;
        this.oscs = [];
        for (let i = 0; i < 4; i++) {
            const s = ctx.createOscillator(); s.type = type; s.detune.value = [-6, 5, -3, 7][i]; s.frequency.value = 220;
            const g = ctx.createGain(); g.gain.value = level * (i === 3 ? 0.5 : 1);
            s.connect(g).connect(this.f); s.start();
            this.oscs.push(s);
        }
        this.f.connect(this.out).connect(dest);
        // the filter breathes slowly
        this.lfo = ctx.createOscillator(); this.lfo.frequency.value = 0.07;
        const d = ctx.createGain(); d.gain.value = cut * 0.35;
        this.lfo.connect(d).connect(this.f.frequency); this.lfo.start();
    }
    chord(t, notes) { for (let i = 0; i < 4; i++) this.oscs[i].frequency.setTargetAtTime(midi(notes[i % notes.length] + (i === 3 ? -12 : 0)), t, 0.05); }
    setType(type) { for (const s of this.oscs) s.type = type; }
}

// A drum that never stops: a looped noise or a sine, an envelope per hit.
class Drum {
    constructor(M, dest, kind) {
        const A = M.A, ctx = M.ctx;
        this.kind = kind;
        this.env = ctx.createGain(); this.env.gain.value = 0;
        this.out = ctx.createGain(); this.out.gain.value = 0;
        if (kind === 'kick') {
            this.osc = ctx.createOscillator(); this.osc.frequency.value = 50;
            this.osc.connect(this.env); this.osc.start();
        } else {
            this.src = A.loop(A.noiseBuf);
            this.f = ctx.createBiquadFilter();
            if (kind === 'hat') { this.f.type = 'highpass'; this.f.frequency.value = 7500; }
            else { this.f.type = 'bandpass'; this.f.frequency.value = 1700; this.f.Q.value = 0.7; }
            this.src.connect(this.f).connect(this.env);
            if (kind === 'snare') {
                this.osc = ctx.createOscillator(); this.osc.type = 'triangle'; this.osc.frequency.value = 190;
                this.body = ctx.createGain(); this.body.gain.value = 0;
                this.osc.connect(this.body).connect(this.out); this.osc.start();
            }
        }
        this.env.connect(this.out).connect(dest);
    }
    hit(t, v = 1, open = false) {
        const g = this.env.gain;
        if (this.kind === 'kick') {
            const fr = this.osc.frequency;
            fr.setValueAtTime(150, t); fr.exponentialRampToValueAtTime(46, t + 0.1);
            g.setTargetAtTime(0.7 * v, t, 0.002); g.setTargetAtTime(0, t + 0.03, 0.08);
        } else if (this.kind === 'hat') {
            g.setTargetAtTime(0.16 * v, t, 0.001); g.setTargetAtTime(0, t + 0.004, open ? 0.07 : 0.014);
        } else {
            g.setTargetAtTime(0.32 * v, t, 0.001); g.setTargetAtTime(0, t + 0.006, 0.05);
            const b = this.body.gain; b.setTargetAtTime(0.25 * v, t, 0.001); b.setTargetAtTime(0, t + 0.005, 0.03);
        }
    }
}

export class Score {
    constructor(A) {
        this.A = A;
        const ctx = this.ctx = A.ctx;
        // the bus: instruments -> mix -> fade (cue changes, pause) -> duck (speech) -> vol -> out
        this.mix = ctx.createGain();
        this.fade = ctx.createGain(); this.fade.gain.value = 0;
        this.duck = ctx.createGain();
        this.vol = ctx.createGain(); this.vol.gain.value = 0;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 35;
        this.mix.connect(hp).connect(this.fade).connect(this.duck).connect(this.vol);
        this.dest = A.comp;            // past the master gain: heard on the title screen
        this.connected = false;
        // an echo for the bells and the ostinato
        this.echoIn = ctx.createGain(); this.echoIn.connect(this.mix);
        const dl = ctx.createDelay(1.5); dl.delayTime.value = 0.34;
        const fb = ctx.createGain(); fb.gain.value = 0.38;
        const dk = ctx.createBiquadFilter(); dk.type = 'lowpass'; dk.frequency.value = 2400;
        const wet = ctx.createGain(); wet.gain.value = 0.35;
        this.echoIn.connect(dl); dl.connect(dk).connect(fb).connect(dl); dk.connect(wet).connect(this.mix);
        this.delay = dl;
        // the band
        this.pad = new Pad(this, this.mix, 'sawtooth', 900, 0.05);
        this.bass = new Synth(this, this.mix, { type: 'sawtooth', detune: [0, -8], cut: 380, q: 2, peak: 0.16, atk: 0.004, sus: 0.6, dec: 0.08, rel: 0.04, fenv: 3, fdec: 0.06 });
        this.sub = new Synth(this, this.mix, { type: 'sine', cut: 300, peak: 0.24, atk: 0.06, rel: 0.4, glide: 0.02 });
        this.ost = new Synth(this, this.echoIn, { type: 'sawtooth', detune: [0, 7], cut: 1500, q: 1.2, peak: 0.07, atk: 0.003, sus: 0.3, dec: 0.06, rel: 0.03, fenv: 2, fdec: 0.05 });
        this.bell = new Synth(this, this.echoIn, { type: 'triangle', cut: 5000, peak: 0.12, atk: 0.002, sus: 0.0, dec: 0.25, rel: 0.3 });
        this.lead = new Synth(this, this.echoIn, { type: 'square', detune: [0, -6], cut: 2200, q: 0.8, peak: 0.07, atk: 0.02, sus: 0.75, dec: 0.2, rel: 0.12, glide: 0.03 });
        this.brass = [0, 1, 2].map(() => new Synth(this, this.mix, { type: 'sawtooth', detune: [0, 9], cut: 700, q: 1, peak: 0.05, atk: 0.012, sus: 0.5, dec: 0.12, rel: 0.08, fenv: 3.2, fdec: 0.12 }));
        // the menu's Rhodes-like keys: three tines (the pad and the bass hold the rest of the chord)
        this.keys = [0, 1, 2].map(() => new Synth(this, this.mix, { type: 'triangle', detune: [0, 4], cut: 2300, q: 0.7, peak: 0.1, atk: 0.004, sus: 0.3, dec: 0.28, rel: 0.2, fenv: 1.6, fdec: 0.1 }));
        // tape hiss under the menu beat
        this.hiss = A.noiseChannel('bandpass', 5200, 0.5, 0, null, this.mix);
        this.kick = new Drum(this, this.mix, 'kick');
        this.snare = new Drum(this, this.mix, 'snare');
        this.hat = new Drum(this, this.mix, 'hat');
        this.layers = { keys: this.keys.map((k) => k.out), hiss: [this.hiss.g], pad: [this.pad.out], pulse: [this.bass.out, this.sub.out], hats: [this.hat.out], drums: [this.kick.out, this.snare.out], ost: [this.ost.out], brass: this.brass.map((b) => b.out), lead: [this.lead.out, this.bell.out] };
        this.cue = null; this.want = null; this.switchAt = 0;
        this.next = 0; this.step = 0; this.r = rng32(1);
        this.intensity = 0;          // where the play cue is (0..1), smoothed
        this.target = 0;             // where it is going
        this.hold = 0;               // seconds the level is held after the wanted level falls
        this.level = 0;              // how loud the score is just now (for ducking the radio)
        this.silentFor = 99;
        this.skipped = 0;
        this.stats = { notes: 0, cueChanges: 0 };
    }

    // ---------------------------------------------------------------- what to play
    // Every frame (also on the title screen and in menus).
    update(dt, game) {
        const A = this.A, now = A.now(), s = A.settings;
        // (the clock's time, not the game's: a frame the game clamps to 0.2 s still lets the music fall off on time)
        dt = this.lastNow === undefined ? dt : Math.max(0, Math.min(10, now - this.lastNow));
        this.lastNow = now;
        let want = null, target = 0;
        const st = game && game.state;
        if (st === 'title') { want = 'menu'; target = 0; this.target = 0; this.intensity = 0; }      // (the play cue starts from silence)
        else if (st === 'playing' || st === 'switch' || st === 'modal') {
            want = 'play';
            const w = game.police ? game.police.wanted || 0 : 0;
            target = w > 0 ? 0.32 + 0.136 * Math.min(5, w) : 0;
            const M = game.missions, m = M && M.current;
            if (m && !m.failed) {
                const o = m.o, type = o && o.def ? o.def.type : '';
                const hot = type === 'kill' || type === 'defend' || type === 'chase' || type === 'escape' || type === 'survive' || type === 'lose' || type === 'race';
                target = Math.max(target, type === 'scene' ? 0.1 : hot ? 0.62 : 0.24);
            }
            if (this.forced !== undefined && this.forced !== null) target = this.forced;
        }
        // rises in a couple of seconds; after the police have gone it holds, then falls off slowly
        if (target >= this.target) { this.target = target; this.hold = 7; }
        else { this.hold -= dt; if (this.hold <= 0) this.target = target; }
        const k = this.target > this.intensity ? 1 - Math.exp(-dt / 1.6) : 1 - Math.exp(-dt / 9);
        this.intensity += (this.target - this.intensity) * k;
        if (this.intensity < 0.005 && this.target === 0) this.intensity = 0;

        // the cue: a change fades the old one out, then the new one starts on a fresh bar
        if (want !== this.want) { this.want = want; this.switchAt = now + (this.cue ? 0.9 : 0); A.set(this.fade.gain, 0, 0.25); }
        if (this.cue !== this.want && now >= this.switchAt) this.start(this.want, now);
        const paused = st === 'paused';
        const on = this.cue === 'menu' ? 1 : this.cue === 'play' ? (paused ? 0 : 1) : 0;
        const loud = this.cue === 'menu' ? 1 : this.cue === 'play' ? Math.min(1, this.intensity * 2.2) : 0;
        if (this.cue === this.want) A.set(this.fade.gain, on, paused ? 0.15 : 0.6);
        A.set(this.vol.gain, Math.round((s.music ?? 0.5) * (s.volume ?? 0.8) * 0.9 * 1000) / 1000, 0.1);
        this.level = on * loud;
        if (this.cue === 'play') this.mixLayers();
        // speech over it: down a little
        A.set(this.duck.gain, A.speech && A.speech.talking && A.speech.talking.kind !== 'dj' ? 0.55 : 1, 0.2);

        // silent for a while: off the output (costs nothing); back on before a note is heard
        const audible = this.cue && (this.cue === 'menu' || this.intensity > 0.01) && on > 0;
        this.silentFor = audible ? 0 : this.silentFor + dt;
        if (audible && !this.connected) { this.vol.connect(this.dest); this.connected = true; }
        else if (!audible && this.connected && this.silentFor > 3) { this.vol.disconnect(); this.connected = false; }

        if (this.cue && this.connected) this.schedule(now);
    }

    // the play cue's layers by intensity
    mixLayers() {
        const x = this.intensity, A = this.A;
        for (const name in LAYERS) {
            const [a, b] = LAYERS[name];
            const g = Math.round(Math.max(0, Math.min(1, (x - a) / (b - a))) * 100) / 100;
            for (const node of this.layers[name]) A.set(node.gain, g, 0.4);
        }
    }

    start(cue, now) {
        const A = this.A;
        this.cue = cue;
        this.stats.cueChanges++;
        if (!cue) return;
        const C = CUES[cue];
        this.C = C;
        this.spb = 60 / C.bpm / 4;
        this.step = 0;
        this.next = now + 0.1;
        this.r = rng32(C.seed);
        this.delay.delayTime.setTargetAtTime(this.spb * 3, now, 0.05);
        if (cue === 'menu') {
            // its own instruments: soft, round and dusty
            this.pad.setType('triangle'); this.bell.setType('triangle'); this.lead.setType('triangle');
            Object.assign(this.sub.o, { atk: 0.03, rel: 0.25, peak: 0.24, glide: 0.02 });
            this.snare.f.frequency.value = 1400;
            for (const name in this.layers) for (const node of this.layers[name]) A.set(node.gain, 0, 0.3);
            A.set(this.pad.out.gain, 0.7, 0.8); A.set(this.sub.out.gain, 0.9, 0.8); A.set(this.bell.out.gain, 0.6, 0.8); A.set(this.lead.out.gain, 0.8, 0.8);
            for (const k of this.keys) A.set(k.out.gain, 1, 0.8);
            A.set(this.kick.out.gain, 0.8, 0.8); A.set(this.snare.out.gain, 0.55, 0.8); A.set(this.hat.out.gain, 0.5, 0.8);
            A.set(this.hiss.g.gain, 0.012, 0.8);
        } else {
            this.pad.setType('sawtooth'); this.bell.setType('triangle'); this.lead.setType('square');
            Object.assign(this.sub.o, { atk: 0.004, rel: 0.14, peak: 0.3, glide: 0.004 });
            this.snare.f.frequency.value = 1700;
            for (const k of this.keys) A.set(k.out.gain, 0, 0.3);
            A.set(this.hiss.g.gain, 0, 0.3);
        }
        A.set(this.fade.gain, 1, 0.6);
    }

    // ---------------------------------------------------------------- the sequencer
    schedule(now) {
        if (this.next < now) {
            // a stall longer than the lookahead: skip the steps that were missed
            const miss = Math.ceil((now + 0.02 - this.next) / this.spb);
            this.step += miss; this.next += miss * this.spb; this.skipped += miss;
        }
        while (this.next < now + LOOK) {
            if (this.cue === 'menu') this.menuStep(this.step, this.next); else this.playStep(this.step, this.next);
            this.next += this.spb;
            this.step++;
        }
    }

    // the chord of a bar: the phrase (four bars) is chosen by a seeded draw per phrase
    chordAt(bar) {
        const C = this.C, ph = Math.floor(bar / 4);
        const pr = C.phrases[ph === 0 ? 0 : (hash(ph * 7.31 + C.seed) * C.phrases.length) | 0];
        return CH[pr[bar % 4]];
    }
    // a melody note for a beat: a walk on the scale that leans to the chord's tones
    melody(bar, beat, ch) {
        const C = this.C;
        const h = hash(bar * 13.7 + beat * 3.1 + C.seed);
        if (beat === 0 || h < 0.35) return C.key + 12 + ch[(h * 3) | 0];
        const deg = (hash(bar * 5.3 + beat + C.seed * 2) * 7) | 0;
        return C.key + 12 + MINOR[deg];
    }

    // The menu: a lo-fi boom-bap beat. Every odd sixteenth is late (swing) and nothing is quite on the grid.
    menuStep(step, t0) {
        const C = this.C, i = step % 16, bar = Math.floor(step / 16), spb = this.spb, ch = CH7[this.phraseChord(bar)], key = C.key;
        const t = t0 + (i & 1 ? 0.22 * spb : 0) + (hash(step * 0.37 + 5) - 0.5) * 0.008, v = 0.82 + 0.3 * hash(step * 1.7 + 3), b2 = bar % 2;
        this.stats.notes++;
        if (i === 0) {
            this.pad.chord(t, ch.map((n) => key + n));
            this.sub.note(t, key - 24 + ch[0], spb * 9.5, 0.9);
        }
        // the keys: a long chord on the one, a stab on the swung "and" of two, another near the end of the bar
        if (i === 0 || i === (b2 ? 7 : 6) || (i === 11 && hash(bar * 2.7) < 0.6)) {
            const len = i === 0 ? 7 : 1.8;
            for (let k = 0; k < 3; k++) this.keys[k].note(t + k * 0.006, key + 12 + ch[k + 1], spb * len, (i === 0 ? 1 : 0.75) * v);
        }
        // the sub bass walks: the root, then the fifth on the swung "and" of three, a passing note on odd bars
        if (i === 10) this.sub.note(t, key - 24 + ch[2], spb * 4, 0.8 * v);
        else if (i === 14 && b2 === 1) this.sub.note(t, key - 24 + ch[0] + 2, spb * 1.6, 0.6 * v);
        // drums: a dusty kick (not the same every bar), the snare on two and four, hats in swung eighths with ghost notes, crackle
        if (bar >= 2) {
            if (i === 0 || (i === 10 && !b2) || (i === 7 && b2) || (i === 11 && b2 && hash(bar) < 0.5)) this.kick.hit(t, i === 0 ? 1 : 0.8 * v);
            if (i === 4 || i === 12) this.snare.hit(t, 0.8 * v);
            if (i === 15 && bar % 4 === 3) this.snare.hit(t, 0.3);
        }
        if (bar >= 1) {
            if (i % 2 === 0) this.hat.hit(t, (i % 4 === 0 ? 0.6 : 0.4) * v);
            else if (hash(step * 0.91 + 2) < 0.22) this.hat.hit(t, 0.18);
            if (i === 14 && b2) this.hat.hit(t, 0.5, true);
        }
        if (hash(step * 2.3 + 9) < 0.06) this.hat.hit(t + 0.011, 0.07);       // a pop on the record
        // bells: a slow climb through the chord, an octave up on the second half
        if (i % 4 === 0 && (bar >= 2 || i >= 8)) {
            const k = BELLS[(i / 2) % 8];
            this.bell.note(t, key + 12 + ch[k] + (i >= 8 && k === 0 ? 12 : 0), spb * 3, i % 8 === 0 ? 0.7 : 0.45);
        }
        // the tune from the second phrase: a note every half bar, sometimes a quick pair
        if (bar >= 4 && (i === 0 || i === 8 || (i === 12 && hash(bar + 0.5) < 0.4))) {
            const len = i === 12 ? 3.6 : i === 8 && hash(bar * 1.9) < 0.5 ? 3.6 : 7.6;
            this.lead.note(t, this.melody(bar, i / 4, CH[this.phraseChord(bar)]), spb * len, 0.8);
        }
    }

    // The play cue: a trap beat. The hats run in eighths with rolls and triplet bursts, the 808 follows the kicks and slides,
    // the clap is on the third beat (half time), bells play an arpeggio, and stabs and a lead come in last.
    playStep(step, t0) {
        const C = this.C, i = step % 16, bar = Math.floor(step / 16), spb = this.spb, ch = this.chordAt(bar), key = C.key, x = this.intensity;
        const t = t0 + (hash(step * 0.37 + 5) - 0.5) * 0.004, v = 0.86 + 0.28 * hash(step * 1.7 + 3), b4 = bar % 4;
        this.stats.notes++;
        if (i === 0) this.pad.chord(t, ch.map((n) => key + n));
        const kp = KICKS[(bar >> 1) % 4], kv = kp[i] === 'x' ? 1 : kp[i] === 'g' ? 0.4 : 0;
        // the 808: a sine from the root that slides up an octave on some hits; a saw an octave above it
        if (kv) {
            const n = key - 24 + ch[0] + (i === 10 ? 12 : 0);
            if (i === 10 || (i === 14 && b4 === 3)) this.sub.slide(t, n - 3, n, spb * 0.9, spb * 3, kv * v); else this.sub.note(t, n, spb * 3.2, kv * v);
            this.bass.note(t, key - 12 + ch[0], spb * 1.4, 0.7 * v);
            this.kick.hit(t, kv * v);
        }
        // the clap on the third beat, a roll into the next phrase
        if (i === 8) this.snare.hit(t, v);
        if (b4 === 3 && i >= 12 && x > 0.55) this.snare.hit(t, 0.25 + 0.12 * (i - 12));
        // hats: eighths, sixteenths between, a triplet burst or a roll at the ends of phrases
        if (i % 2 === 0) this.hat.hit(t, (i % 4 === 0 ? 0.7 : 0.5) * v);
        else if (x > 0.8 && hash(bar * 3.1 + i) < 0.4) this.hat.hit(t, 0.28);
        if ((i === 10 && b4 % 2 === 1) || (i === 6 && b4 === 2)) for (let k = 1; k < 3; k++) this.hat.hit(t + k * spb * 2 / 3, 0.4 + 0.12 * k);
        if (b4 === 3 && i >= 12) this.hat.hit(t + spb / 2, 0.35 + 0.1 * (i - 12));
        if (i === 14) this.hat.hit(t, 0.6, true);
        // bells: an arpeggio in eighths, in the echo
        if (i % 2 === 0) {
            const up = UP[(i / 2) % 4] + (i >= 8 ? 1 : 0);
            this.ost.note(t, key + 12 + ch[up % 3] + (up >= 3 ? 12 : 0), spb * 1.6, i % 4 === 0 ? 1 : 0.65);
        }
        // synth stabs on the off-beats
        if (i === 0 || i === 6 || i === 11) for (let k = 0; k < 3; k++) this.brass[k].note(t, key + ch[k], spb * (i === 0 ? 3.5 : 1.6), i === 0 ? 1 : 0.8);
        // the lead: a melody in quarters and eighths, bells above it in the fullest part
        if (i % 4 === 0 || (i % 4 === 2 && hash(bar * 3.3 + i) < 0.3)) this.lead.note(t, this.melody(bar, i / 2, ch), spb * (i % 4 === 0 ? 1.8 : 0.9), 0.9);
        if (i % 4 === 0 && x > 0.9) this.bell.note(t, key + 24 + ch[(i / 4) % 3], spb * 1.5, 0.5);
    }

    // The chord of a bar of the menu, by name (the progressions of CUES, as above)
    phraseChord(bar) {
        const C = this.C, ph = Math.floor(bar / 4);
        return C.phrases[ph === 0 ? 0 : (hash(ph * 7.31 + C.seed) * C.phrases.length) | 0][bar % 4];
    }

    // For tests and the sound test: hold the play cue at an intensity (null lets go).
    force(x) { this.forced = x; }
}

function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
