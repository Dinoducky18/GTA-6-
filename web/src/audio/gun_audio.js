// Gun sounds, synthesized with WebAudio like every other sound in the game: no files.
// This module stands beside audio.js and only borrows its AudioContext and its effects
// output (audio.ctx, audio.sfx), so the two can change independently.
//
// The player's own gun sounds at the player (audio.sfx, into the reverb of the place).
// Anything else happens somewhere: sound.at(pos).shot(...), sound.at(hit).hit(...),
// sound.at(pos).ricochet(...) play through a voice of the spatial pool (spatial.js) at
// that place, with the distance, the air and the buildings between doing what vol did
// before (vol is then the loudness at the source, normally 1). A shot that would not
// be heard, or that matters less than everything else playing, is not played at all.

const SHOTS = {
    //         crack: gain, filter Hz, decay s;  body: Hz, gain, decay s;  tail decay s
    pistol: { g: 0.75, f: 2600, d: 0.11, bf: 150, bg: 0.6, bd: 0.12, tail: 0.35 },
    smg: { g: 0.6, f: 3000, d: 0.08, bf: 170, bg: 0.45, bd: 0.09, tail: 0.25 },
    rifle: { g: 0.85, f: 2300, d: 0.12, bf: 120, bg: 0.7, bd: 0.14, tail: 0.5 },
    shotgun: { g: 1.0, f: 1500, d: 0.2, bf: 85, bg: 0.9, bd: 0.22, tail: 0.6 },
    sniper: { g: 1.0, f: 1700, d: 0.2, bf: 80, bg: 0.9, bd: 0.26, tail: 0.9 },
    heavy: { g: 0.95, f: 1900, d: 0.15, bf: 95, bg: 0.85, bd: 0.18, tail: 0.6 },
    magnum: { g: 0.95, f: 2000, d: 0.16, bf: 110, bg: 0.9, bd: 0.2, tail: 0.6 },
    cannon: { g: 1.1, f: 1300, d: 0.28, bf: 60, bg: 1.0, bd: 0.35, tail: 1.1 },
};

export class GunAudio {
    constructor(audio) {
        this.audio = audio;
        this.noise = null;
        this.pos = null;          // the place of the next sound (at())
        this.dest = null;         // where the sound being made goes
    }

    get ctx() { return this.audio && this.audio.ok ? this.audio.ctx : null; }
    out() { const a = this.audio; return this.dest || a.sfx || a.master || a.ctx.destination; }
    // (the game audio's clock: the same as the context's, except when rendering to a file)
    now() { const a = this.audio; return a.now ? a.now() : a.ctx.currentTime; }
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

    buffer(ctx) {
        if (this.noise && this.noise.sampleRate === ctx.sampleRate) return this.noise;
        const len = Math.floor(ctx.sampleRate * 1.5);
        this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        return this.noise;
    }

    // Filtered noise that dies away: cracks, hisses, clicks.
    burst(gain, freq, decay, type = 'lowpass', q = 0.7, delay = 0) {
        const ctx = this.ctx;
        if (!ctx) return;
        try {
            const t = this.now() + delay;
            const s = ctx.createBufferSource(); s.buffer = this.buffer(ctx);
            const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
            const g = ctx.createGain(); g.gain.setValueAtTime(Math.max(0.0001, gain), t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
            s.connect(f).connect(g).connect(this.out());
            s.start(t, Math.random()); s.stop(t + decay + 0.05);
            this.track(s, g, t + decay + 0.05);
        } catch (e) { /* no sound is not an error */ }
    }
    tone(freq, gain, dur, type = 'sine', slide = 0, delay = 0) {
        const ctx = this.ctx;
        if (!ctx) return;
        try {
            const t = this.now() + delay;
            const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
            if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
            const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g).connect(this.out());
            o.start(t); o.stop(t + dur + 0.05);
            this.track(o, g, t + dur + 0.05);
        } catch (e) { /* no sound is not an error */ }
    }

    // A shot: a sharp crack, a low thump, an echo off the buildings. vol falls with
    // distance for other people's shots; a suppressor leaves a soft cough.
    shot(kind, quiet = false, vol = 1) {
        const S = SHOTS[kind] || SHOTS.pistol;
        if (vol <= 0.01) { this.pos = null; return; }
        if (!this.begin(quiet ? 'small' : 'gun', S.g * vol)) return;
        if (quiet) {
            this.burst(0.3 * vol, 1400, 0.07, 'bandpass', 0.8);
            this.burst(0.16 * vol, 5200, 0.05, 'highpass');
            this.tone(S.bf * 1.4, 0.2 * vol, 0.06, 'sine', 0.6);
            this.end();
            return;
        }
        this.burst(S.g * vol, S.f, S.d);
        this.burst(S.g * 0.5 * vol, 6000, S.d * 0.5, 'highpass');
        this.tone(S.bf, S.bg * vol, S.bd, 'sine', 0.45);
        this.burst(S.g * 0.16 * vol, 700, S.tail, 'lowpass', 0.5, 0.03);
        this.end();
    }
    dry() { this.burst(0.25, 3200, 0.03, 'bandpass', 4); }
    equip() { this.burst(0.2, 1800, 0.05, 'bandpass', 2); this.burst(0.25, 2600, 0.04, 'bandpass', 3, 0.09); }
    // stage 0: magazine out, 1: magazine in, 2: the bolt or slide goes home
    reload(stage) {
        if (stage === 0) { this.burst(0.3, 1500, 0.06, 'bandpass', 3); this.tone(240, 0.12, 0.05, 'triangle', 0.7, 0.02); }
        else if (stage === 1) { this.burst(0.35, 1100, 0.07, 'bandpass', 2.5); this.tone(180, 0.18, 0.06, 'triangle', 0.8); }
        else { this.burst(0.4, 2400, 0.05, 'bandpass', 3); this.burst(0.35, 3000, 0.05, 'bandpass', 3, 0.08); }
    }
    shell() { this.burst(0.3, 1300, 0.06, 'bandpass', 2.5); this.tone(210, 0.12, 0.05, 'triangle', 0.8); }
    pump() { this.burst(0.4, 900, 0.09, 'bandpass', 1.5); this.burst(0.4, 1200, 0.08, 'bandpass', 1.5, 0.16); }
    // what the bullet met
    hit(kind, vol = 1) {
        if (!this.begin(kind === 'glass' ? 'glass' : 'small', vol)) return;
        this.hitSound(kind, vol);
        this.end();
    }
    hitSound(kind, vol) {
        if (kind === 'metal') { this.tone(1900 + Math.random() * 1400, 0.1 * vol, 0.12, 'triangle', 0.85); this.burst(0.2 * vol, 4200, 0.05, 'highpass'); }
        else if (kind === 'glass') { this.burst(0.3 * vol, 5200, 0.16, 'highpass'); this.tone(3200, 0.06 * vol, 0.1, 'sine', 1.3); }
        else if (kind === 'body') this.burst(0.3 * vol, 500, 0.08);
        else if (kind === 'water') { this.burst(0.25 * vol, 1500, 0.2, 'bandpass', 0.6); this.burst(0.12 * vol, 500, 0.3, 'lowpass', 0.7, 0.05); }
        else if (kind === 'wood') { this.burst(0.26 * vol, 900, 0.06, 'bandpass', 1.2); this.tone(260 + Math.random() * 80, 0.1 * vol, 0.07, 'triangle', 0.7); }
        else this.burst(0.22 * vol, 1700, 0.07);
    }
    // A bullet that glances off steel and sings away: a whine that falls (or, now and
    // then, rises), with a little wobble, after the ping of the hit.
    ricochet(vol = 1) {
        const ctx = this.ctx;
        if (!ctx || vol <= 0.05 || !this.begin('small', vol)) { this.pos = null; return; }
        try {
            const t = this.now() + 0.015, dur = 0.32 + Math.random() * 0.22;
            const f0 = 2300 + Math.random() * 1500, f1 = Math.random() < 0.8 ? f0 * (0.34 + Math.random() * 0.2) : f0 * 1.35;
            const o = ctx.createOscillator(); o.type = 'sine';
            o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
            const wob = ctx.createOscillator(); wob.frequency.value = 26 + Math.random() * 18;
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
    // a bullet that passes close, and one that lands
    whizz() { this.tone(2400, 0.07, 0.16, 'sawtooth', 0.35); }
    hurt() { this.tone(110, 0.45, 0.18, 'sine', 0.5); this.burst(0.3, 600, 0.1); }
    punch() { this.burst(0.35, 420, 0.09); this.tone(95, 0.3, 0.1, 'sine', 0.6); }
    // the bell of a range target
    ding(k = 1) { this.tone(1500 + 500 * k, 0.16, 0.5, 'sine'); this.tone(3020 + 900 * k, 0.07, 0.35, 'sine'); }
}
