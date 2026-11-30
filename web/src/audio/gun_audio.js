// Gun sounds, synthesized with WebAudio like every other sound in the game: no files.
// This module stands beside audio.js and only borrows its AudioContext and its effects
// output (audio.ctx, audio.sfx), so the two can change independently.
//
// The player's own gun sounds at the player (audio.sfx, into the reverb of the place).
// Anything else happens somewhere: sound.at(pos).shot(...), sound.at(hit).hit(...),
// sound.at(pos).ricochet(...) play through a voice of the spatial pool (spatial.js) at
// that place, with the distance, the air and the buildings between doing what vol did
// before (vol is then the loudness at the source, normally 1), and the sound arriving late
// by distance / 343 m/s. A shot that would not be heard, or that matters less than
// everything else playing, is not played at all.
//
// A shot is built the way a real one is heard (and measured, web/test/sfx_accuracy.mjs):
//   crack    the bullet's shock wave, when it flies faster than sound: a very short, sharp
//            click of high-frequency noise (3 to 8 kHz). None for a subsonic round, a
//            suppressed shot or a shotgun's slug.
//   blast    the muzzle's gas: a burst in the middle (0.5 to 1.5 kHz) that is the "bark"
//   boom     the low thump of the pressure (50 to 200 Hz), longer for a bigger charge and
//            sliding down in pitch as the gas cools
//   rumble   the low noise behind it that dies away
//   action   the slide, bolt carrier or gas piston, a few ms to 100 ms after the shot
//   casing   brass bouncing on the ground, a fifth of a second later
//   echo     what the place sends back: nothing in a room (the reverb has it), one far,
//            faint slap in open country, two among houses, a quick flutter between tall
//            buildings, a ringing train in a tunnel
// Full-auto fire is a stream of separate shots (each with its own small variation in pitch
// and level), and the extras (casings, echoes, the action) thin out as the rate rises,
// so that nothing buzzes, nothing piles up in the voice pool and the cost stays flat.

// ck: crack gain (0 for none), cf: its band centre Hz; bf, bg, bd: the blast's band centre, gain, decay;
// bm, bmg, bmd: the boom's start pitch Hz, gain, length s; rl, rg, rd: the rumble's lowpass Hz, gain, decay;
// act: the mechanism; casing: 'brass' or 'hull'
const GUN_LEVEL = 1.5;      // body and boom against the rest of the mix (the crack stays as it is: the peak is the limit)
const SHOTS = {
    pistol: { g: 0.75, ck: 0.5, cf: 3800, bf: 1300, bg: 0.7, bd: 0.05, bm: 190, bmg: 0.55, bmd: 0.1, rl: 480, rg: 0.2, rd: 0.22, act: 'slide', casing: 'brass' },
    smg: { g: 0.6, ck: 0.5, cf: 5200, bf: 1900, bg: 0.6, bd: 0.03, bm: 250, bmg: 0.3, bmd: 0.06, rl: 650, rg: 0.1, rd: 0.14, act: 'slide', casing: 'brass' },
    rifle: { g: 0.85, ck: 1.5, cf: 4600, bf: 900, bg: 0.8, bd: 0.06, bm: 125, bmg: 0.75, bmd: 0.13, rl: 320, rg: 0.28, rd: 0.38, act: 'carrier', casing: 'brass' },
    heavy: { g: 0.95, ck: 1.6, cf: 3800, bf: 700, bg: 0.9, bd: 0.07, bm: 95, bmg: 0.85, bmd: 0.17, rl: 260, rg: 0.34, rd: 0.45, act: 'carrier', casing: 'brass' },
    magnum: { g: 0.95, ck: 0.6, cf: 3300, bf: 800, bg: 1.0, bd: 0.085, bm: 135, bmg: 0.9, bmd: 0.18, rl: 360, rg: 0.3, rd: 0.34, act: null, casing: null },
    shotgun: { g: 1.0, ck: 0.12, cf: 2600, bf: 520, bg: 1.0, bd: 0.11, bm: 82, bmg: 1.0, bmd: 0.22, rl: 250, rg: 0.4, rd: 0.5, act: null, casing: 'hull' },
    sniper: { g: 1.0, ck: 1.9, cf: 3400, bf: 600, bg: 0.9, bd: 0.1, bm: 70, bmg: 1.0, bmd: 0.28, rl: 200, rg: 0.5, rd: 0.85, act: null, casing: 'brass' },
    cannon: { g: 1.1, ck: 1.9, cf: 2800, bf: 420, bg: 1.0, bd: 0.14, bm: 52, bmg: 1.1, bmd: 0.38, rl: 160, rg: 0.6, rd: 1.1, act: null, casing: 'brass' },
    minigun: { g: 0.5, ck: 0.4, cf: 4400, bf: 1000, bg: 0.45, bd: 0.03, bm: 150, bmg: 0.3, bmd: 0.05, rl: 420, rg: 0.1, rd: 0.12, act: null, casing: null },
};
import { MINI } from '../core/edition.js';
export const SHOT_KINDS = Object.keys(SHOTS);

// What the place sends back: [delay s, level against the shot, lowpass Hz, decay s]
const ECHOES = {
    open: [[0.42, 0.13, 1500, 0.24]],
    suburb: [[0.11, 0.2, 2200, 0.1], [0.24, 0.11, 1700, 0.15]],
    canyon: [[0.05, 0.3, 3000, 0.07], [0.12, 0.25, 2600, 0.1], [0.21, 0.18, 2200, 0.13], [0.33, 0.1, 1800, 0.18]],
    underpass: [[0.035, 0.34, 2400, 0.06], [0.085, 0.3, 2100, 0.07], [0.14, 0.26, 1900, 0.08], [0.2, 0.22, 1700, 0.09], [0.27, 0.18, 1500, 0.1], [0.35, 0.14, 1300, 0.12], [0.45, 0.1, 1100, 0.14]],
};

export class GunAudio {
    constructor(audio) {
        this.audio = audio;
        this.noise = null;
        this.pos = null;          // the place of the next sound (at())
        this.dest = null;         // where the sound being made goes
        this.lastShot = -9; this.lastEcho = -9; this.lastCase = -9;
        this.stats = { shots: 0, lite: 0, nodes: 0 };
    }

    get ctx() { return this.audio && this.audio.ok ? this.audio.ctx : null; }
    out() { const a = this.audio; return this.dest || a.sfx || a.master || a.ctx.destination; }
    // (the game audio's clock: the same as the context's, except when rendering to a file)
    now() { const a = this.audio; return a.now ? a.now() : a.ctx.currentTime; }
    rnd() { const a = this.audio; return a && a.rnd ? a.rnd() : Math.random(); }
    // The next sound happens at p (anything with x, y, z).
    at(p) { this.pos = p || null; return this; }
    // Start a sound: through a voice at its place, or at the player. False: not heard.
    begin(kind, level) {
        const a = this.audio, p = this.pos;
        this.pos = null; this.dest = null;
        if (!this.ctx) return false;
        if (!p || !a.space) return true;
        this.dest = a.space.shot(p.x, p.y || 0, p.z, kind, level);
        return !!this.dest;
    }
    end() { this.dest = null; }
    track(src, tail, t) {
        const a = this.audio, dest = this.out();
        if (a.track) a.track(src, tail, dest, t); else src.onended = () => tail.disconnect();
    }
    // (a sound at a place starts late by its distance)
    late() { const a = this.audio; return a && a.dly ? a.dly(this.out()) : 0; }

    buffer(ctx) {
        const a = this.audio;
        if (a && a.noiseBuf) return a.noiseBuf;
        if (this.noise && this.noise.sampleRate === ctx.sampleRate) return this.noise;
        const len = Math.floor(ctx.sampleRate * 1.5);
        this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        return this.noise;
    }

    // Filtered noise that dies away: cracks, hisses, clicks. (A 0.4 ms rise at the start:
    // a hard step in the first sample is a click of its own, apart from the shot's.)
    burst(gain, freq, decay, type = 'lowpass', q = 0.7, delay = 0) {
        const ctx = this.ctx;
        if (!ctx) return;
        try {
            const t = this.now() + delay + this.late();
            const s = ctx.createBufferSource(); s.buffer = this.buffer(ctx);
            const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t + 0.0004); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
            s.connect(f).connect(g).connect(this.out());
            s.loop = true; s.start(t, this.rnd() * 1.2); s.stop(t + decay + 0.05);
            this.track(s, g, t + decay + 0.05);
            this.stats.nodes += 3;
        } catch (e) { /* no sound is not an error */ }
    }
    // Noise through a bandpass that sweeps from f0 to f1: a bullet going by, a thing sliding.
    sweep(gain, f0, f1, dur, q = 1.2, delay = 0) {
        const ctx = this.ctx;
        if (!ctx) return;
        try {
            const t = this.now() + delay + this.late();
            const s = ctx.createBufferSource(); s.buffer = this.buffer(ctx);
            const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
            f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            s.connect(f).connect(g).connect(this.out());
            s.loop = true; s.start(t, this.rnd() * 1.2); s.stop(t + dur + 0.05);
            this.track(s, g, t + dur + 0.05);
            this.stats.nodes += 3;
        } catch (e) { /* no sound is not an error */ }
    }
    tone(freq, gain, dur, type = 'sine', slide = 0, delay = 0) {
        const ctx = this.ctx;
        if (!ctx) return;
        try {
            const t = this.now() + delay + this.late();
            const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
            if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
            const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g).connect(this.out());
            o.start(t); o.stop(t + dur + 0.05);
            this.track(o, g, t + dur + 0.05);
            this.stats.nodes += 2;
        } catch (e) { /* no sound is not an error */ }
    }

    // Which kind of place the shot is heard in: 'room', 'open', 'suburb', 'canyon', 'underpass'.
    place() {
        const sp = this.audio && this.audio.spaces;
        if (!sp) return 'open';
        if (sp.indoor) return 'room';
        const n = sp.name;
        return n === 'canyon' || n === 'suburb' || n === 'underpass' ? n : 'open';
    }

    // A shot: the crack, the blast, the boom, the mechanism, the casing and what the place
    // sends back. vol falls with distance for other people's shots; a suppressor leaves a
    // soft cough and the clatter of the mechanism.
    shot(kind, quiet = false, vol = 1) {
        const S = SHOTS[kind] || SHOTS.pistol;
        if (vol <= 0.01) { this.pos = null; return; }
        if (!this.begin(quiet ? 'small' : 'gun', S.g * vol)) return;
        const now = this.now(), gap = now - this.lastShot;
        this.lastShot = now;
        // a stream of shots (full auto): each one a little different, the extras thinned out
        const lite = gap < 0.11;
        this.stats.shots++; if (lite) this.stats.lite++;
        const pv = 0.94 + 0.12 * this.rnd(), gv = (0.88 + 0.24 * this.rnd()) * vol;
        if (quiet) {
            // subsonic, and the gas is trapped and cooled: a low cough, a breath of air, and
            // the mechanism is the loudest thing (the slide's clack, the bolt)
            this.burst(0.3 * gv, 750 * pv, 0.035, 'bandpass', 0.8);
            this.burst(0.12 * gv, 4600, 0.03, 'highpass');
            this.tone(S.bm * 0.9 * pv, 0.16 * gv, 0.06, 'sine', 0.55);
            if (S.act) this.action(S.act, 1.5 * gv, lite);
            if (!lite) this.casing(S, gv);
            this.end();
            return;
        }
        // a stream of shots (full auto): the lighter the faster it comes, so that the cost stays flat
        // (rapid: under 50 ms apart, 1200 rounds a minute and up; lite: under 110 ms)
        const rapid = gap < 0.05;
        if (rapid) {
            // one bright burst for the crack and the bark, and the boom
            this.burst(S.bg * GUN_LEVEL * gv, S.bf * pv * 1.4, S.bd, 'bandpass', 0.6);
            this.tone(S.bm * pv, S.bmg * GUN_LEVEL * gv, S.bmd * 0.8, 'sine', 0.5);
            this.end();
            return;
        }
        // crack: the shock wave of a supersonic bullet, very short and bright
        if (S.ck > 0.05) {
            if (lite) this.burst(S.ck * gv, S.cf * pv, 0.007, 'highpass', 0.7);
            else {
                this.burst(S.ck * gv, 1800, 0.004, 'highpass', 0.7);
                this.burst(S.ck * 0.85 * gv, S.cf * pv, 0.009, 'bandpass', 1.1);
            }
        }
        // blast: the bark of the muzzle gas
        this.burst(S.bg * GUN_LEVEL * gv, S.bf * pv, S.bd, 'bandpass', 0.7);
        if (!lite) this.burst(S.g * 0.3 * gv, 6000, S.bd * 0.5, 'highpass');
        // boom: the pressure, sliding down as it cools
        this.tone(S.bm * pv, S.bmg * GUN_LEVEL * gv, S.bmd, 'sine', 0.5);
        // rumble behind it
        if (!lite) this.burst(S.rg * GUN_LEVEL * gv, S.rl, S.rd, 'lowpass', 0.5, 0.012);
        if (!lite) {
            if (S.act) this.action(S.act, gv, false);
            this.casing(S, gv);
        }
        this.echoes(S, gv, lite);
        this.end();
    }

    // What the place sends back (not in a room: the reverb is the room).
    echoes(S, gv, lite) {
        const now = this.now(), table = ECHOES[this.place()];
        if (!table) return;
        // (a stream of shots: the echoes of one run into the next, so every fourth one or so is enough)
        if (lite && now - this.lastEcho < 0.35) return;
        this.lastEcho = now;
        const k = S.g * gv;
        for (let i = 0; i < table.length; i++) {
            const [dt, g, f, d] = table[i];
            this.burst(k * g, f, d, 'lowpass', 0.6, dt * (0.92 + 0.16 * this.rnd()));
        }
        // a tunnel also keeps the low end ringing
        if (this.place() === 'underpass') this.burst(k * 0.2, 260, 0.9, 'lowpass', 0.5, 0.05);
    }

    // The mechanism: a slide goes back and forward; a rifle's carrier and piston clank.
    action(kind, gain, lite) {
        if (kind === 'slide') {
            this.burst(0.11 * gain, 2300, 0.014, 'bandpass', 3, 0.03);
            this.tone(330, 0.04 * gain, 0.03, 'triangle', 0.7, 0.032);
            if (!lite) { this.burst(0.1 * gain, 2900, 0.012, 'bandpass', 3.2, 0.1); this.tone(260, 0.035 * gain, 0.03, 'triangle', 0.7, 0.102); }
        } else {
            this.burst(0.12 * gain, 1500, 0.022, 'bandpass', 2.2, 0.02);
            if (!lite) this.tone(210, 0.05 * gain, 0.04, 'triangle', 0.7, 0.024);
        }
    }

    // The empty case on the ground, a fifth of a second later: brass rings three times and
    // settles; a shotgun's hull is a duller bounce. (At most one casing sound in 0.12 s.)
    casing(S, gv) {
        if (!S.casing || MINI) return;      // (round 15: no shell casings in the Mini edition)
        const now = this.now();
        if (now - this.lastCase < 0.12) return;
        this.lastCase = now;
        const d = 0.2 + 0.16 * this.rnd();
        if (S.casing === 'hull') {
            this.burst(0.07 * gv, 900, 0.045, 'bandpass', 1.4, d);
            this.tone(420, 0.04 * gv, 0.05, 'triangle', 0.8, d);
            this.burst(0.04 * gv, 800, 0.035, 'bandpass', 1.4, d + 0.11);
            return;
        }
        const f = 3500 + 1700 * this.rnd();
        let t = d;
        for (let i = 0; i < 3; i++) {
            this.tone(f * (1 + 0.04 * i), 0.05 * gv * Math.pow(0.55, i), 0.06, 'sine', 0.98, t);
            t += 0.075 * Math.pow(0.7, i) + 0.01 * this.rnd();
        }
    }

    dry() { this.burst(0.25, 3200, 0.03, 'bandpass', 4); }
    equip() { this.burst(0.2, 1800, 0.05, 'bandpass', 2); this.burst(0.25, 2600, 0.04, 'bandpass', 3, 0.09); }
    // stage 0: magazine out, 1: magazine in, 2: the bolt or slide goes home
    reload(stage) {
        if (stage === 0) {
            // the release, the magazine sliding out, and it landing
            this.burst(0.3, 1500, 0.06, 'bandpass', 3); this.tone(240, 0.12, 0.05, 'triangle', 0.7, 0.02);
            this.sweep(0.06, 900, 500, 0.08, 1.5, 0.05);
            this.burst(0.12, 300, 0.07, 'lowpass', 0.8, 0.28); this.tone(1700, 0.03, 0.05, 'sine', 0.9, 0.285);
        } else if (stage === 1) {
            // sliding up into the well, then seating with a clack
            this.sweep(0.07, 500, 1000, 0.07, 1.5);
            this.burst(0.35, 1100, 0.07, 'bandpass', 2.5, 0.07); this.tone(180, 0.18, 0.06, 'triangle', 0.8, 0.07);
        } else {
            // the bolt or slide: back with a rasp, forward with a click, locking
            this.burst(0.25, 2000, 0.05, 'bandpass', 2.5);
            this.sweep(0.05, 1800, 900, 0.07, 1.2, 0.02);
            this.burst(0.4, 2400, 0.05, 'bandpass', 3, 0.1); this.burst(0.35, 3000, 0.05, 'bandpass', 3, 0.14);
        }
    }
    // a shell going into a tube, or a round being fed
    shell() { this.burst(0.3, 1300, 0.06, 'bandpass', 2.5); this.tone(210, 0.12, 0.05, 'triangle', 0.8); this.tone(2100, 0.03, 0.04, 'sine', 0.9, 0.02); }
    // the pump: the slide rakes back (the spent hull clatters out) and forward (a round is chambered)
    pump() {
        this.burst(0.35, 900, 0.09, 'bandpass', 1.5); this.sweep(0.05, 1500, 700, 0.07, 1.2);
        this.burst(0.15, 1200, 0.04, 'bandpass', 1.4, 0.09);
        this.burst(0.4, 1200, 0.08, 'bandpass', 1.5, 0.16); this.tone(240, 0.12, 0.04, 'triangle', 0.7, 0.165);
    }
    // what the bullet met
    hit(kind, vol = 1) {
        if (!this.begin(kind === 'glass' ? 'glass' : 'small', vol)) return;
        this.hitSound(kind, vol);
        this.end();
    }
    hitSound(kind, vol) {
        const r = this.rnd();
        if (kind === 'metal') {
            // a sharp tick, a bright ring that dies fast, and a thin dull thunk of the panel
            this.tone(1900 + r * 1400, 0.1 * vol, 0.12, 'triangle', 0.85); this.tone((1900 + r * 1400) * 1.62, 0.04 * vol, 0.07, 'sine', 0.9);
            this.burst(0.2 * vol, 4200, 0.05, 'highpass'); this.burst(0.12 * vol, 420, 0.04, 'bandpass', 1.2);
        } else if (kind === 'glass') {
            this.burst(0.3 * vol, 5200, 0.16, 'highpass'); this.tone(3200, 0.06 * vol, 0.1, 'sine', 1.3);
            this.tone(5800 + r * 1500, 0.03 * vol, 0.06, 'sine', 0.95, 0.03);
        } else if (kind === 'body') {
            // flesh: a wet slap and a low thump of the body, no ring at all
            this.burst(0.34 * vol, 380, 0.07, 'lowpass', 0.8); this.burst(0.1 * vol, 1500, 0.03, 'bandpass', 0.8);
            this.tone(140, 0.16 * vol, 0.07, 'sine', 0.5);
        } else if (kind === 'water') {
            // a plink as the bullet goes in, the splash and the dull push of the water
            this.tone(500, 0.1 * vol, 0.12, 'sine', 2.8); this.burst(0.2 * vol, 1800, 0.15, 'bandpass', 0.6); this.burst(0.14 * vol, 400, 0.25, 'lowpass', 0.7, 0.04);
        } else if (kind === 'wood') {
            // a dull knock and a splinter's crack
            this.burst(0.28 * vol, 700, 0.05, 'bandpass', 1.2); this.tone(200 + r * 120, 0.12 * vol, 0.06, 'triangle', 0.7); this.burst(0.07 * vol, 3200, 0.02, 'highpass', 0.7, 0.012);
        } else if (kind === 'wall') {
            // concrete or brick: a hard smack, a thud behind it, chips and dust ticking down
            this.burst(0.28 * vol, 1500, 0.03, 'bandpass', 1); this.burst(0.2 * vol, 300, 0.06, 'lowpass', 0.8);
            this.burst(0.08 * vol, 3500, 0.015, 'highpass', 0.7, 0.04); this.burst(0.06 * vol, 2800, 0.012, 'highpass', 0.7, 0.09);
        } else if (kind === 'dirt') {
            // earth: a soft thump and a spray of grit
            this.burst(0.25 * vol, 450, 0.07, 'lowpass', 0.7); this.burst(0.04 * vol, 3000, 0.05, 'highpass', 0.7, 0.01);
        } else this.burst(0.22 * vol, 1700, 0.07);
    }
    // A bullet that glances off steel and sings away: a whine that falls (or, now and
    // then, rises), with a little wobble, after the ping of the hit.
    ricochet(vol = 1) {
        const ctx = this.ctx;
        if (!ctx || vol <= 0.05 || !this.begin('small', vol)) { this.pos = null; return; }
        try {
            const t = this.now() + 0.015 + this.late(), dur = 0.32 + this.rnd() * 0.22;
            const f0 = 2300 + this.rnd() * 1500, f1 = this.rnd() < 0.8 ? f0 * (0.34 + this.rnd() * 0.2) : f0 * 1.35;
            const o = ctx.createOscillator(); o.type = 'sine';
            o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
            const wob = ctx.createOscillator(); wob.frequency.value = 26 + this.rnd() * 18;
            const wg = ctx.createGain(); wg.gain.value = 55;
            wob.connect(wg).connect(o.frequency);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.085 * vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g).connect(this.out());
            o.start(t); wob.start(t); o.stop(t + dur + 0.05); wob.stop(t + dur + 0.05);
            this.track(o, g, t + dur + 0.05);
            wob.onended = () => wob.disconnect();
        } catch (e) { /* no sound is not an error */ }
        this.end();
    }
    // The tick of the hit marker: a hit, a kill or a head shot (lower, two notes), a
    // tyre or a pane broken (a bright click).
    marker(kind) {
        if (kind === 'kill' || kind === 'head') { this.tone(620, 0.11, 0.07, 'triangle', 0.8); this.tone(kind === 'head' ? 1240 : 930, 0.1, 0.09, 'triangle', 0.9, 0.06); }
        else if (kind === 'break') { this.tone(1900, 0.07, 0.04, 'square', 1.1); this.burst(0.07, 5000, 0.04, 'highpass'); }
        else this.tone(1500, 0.075, 0.035, 'triangle', 0.9);
    }
    tyre() { this.burst(0.7, 700, 0.18); this.burst(0.3, 3000, 0.9, 'highpass', 0.5, 0.05); }
    // a bullet that passes close: the snap of its shock wave, then a whip that falls away
    whizz() { this.burst(0.2, 4600, 0.012, 'bandpass', 1.4); this.sweep(0.12, 6500, 1700, 0.16, 1.1); }
    hurt() { this.tone(110, 0.45, 0.18, 'sine', 0.5); this.burst(0.3, 600, 0.1); }
    punch() { this.burst(0.35, 420, 0.09); this.tone(95, 0.3, 0.1, 'sine', 0.6); }
    // the bell of a range target
    ding(k = 1) { this.tone(1500 + 500 * k, 0.16, 0.5, 'sine'); this.tone(3020 + 900 * k, 0.07, 0.35, 'sine'); }
}
