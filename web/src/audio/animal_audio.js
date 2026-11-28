// Animal calls, synthesized like everything else (no audio files): a voice is a buzzing
// source (a sawtooth or a pulse, the vocal folds) shaped by one or two band-pass
// "formants" (the mouth), with a pitch contour, vibrato or tremolo where the animal has
// them; breath and scratchy sounds are filtered noise. Each call is a handful of nodes
// that stop by themselves.
//
//   voice.call(kind, gain, pan, size)   kind: bark moo neigh baa bleat oink grunt cluck gull song
//                                       coo wings quack meow howl yip hoot screech growl snort
//                                       squeak chitter splash
// size (about 1): bigger animals call lower.

export class AnimalVoice {
    constructor(A) {
        this.A = A;
    }

    out(gain, pan) {
        const A = this.A, ctx = A.ctx;
        const g = ctx.createGain(); g.gain.value = gain;
        const p = A.pan(pan);
        g.connect(p).connect(A.sfx);
        return g;
    }

    // A voiced sound: pitch contour pts [[t, hz], ...], formant (hz, q), envelope
    // [attack, hold, release], vibrato [hz, depth in cents], tremolo [hz, depth].
    voiced(dest, t, pts, o = {}) {
        const ctx = this.A.ctx;
        const osc = ctx.createOscillator();
        osc.type = o.type || 'sawtooth';
        osc.frequency.setValueAtTime(pts[0][1], t);
        for (let i = 1; i < pts.length; i++) osc.frequency.exponentialRampToValueAtTime(Math.max(20, pts[i][1]), t + pts[i][0]);
        const dur = pts[pts.length - 1][0];
        if (o.vib) {
            const v = ctx.createOscillator(); v.frequency.value = o.vib[0];
            const vg = ctx.createGain(); vg.gain.value = o.vib[1];
            v.connect(vg).connect(osc.detune); v.start(t); v.stop(t + dur + 0.1);
        }
        let node = osc;
        const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = o.f1 || 900; f1.Q.value = o.q1 || 2;
        if (o.f1to) f1.frequency.exponentialRampToValueAtTime(o.f1to, t + dur);
        node.connect(f1); node = f1;
        const env = ctx.createGain();
        const [att, rel] = o.env || [0.02, 0.08];
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(o.peak || 1, t + att);
        env.gain.setValueAtTime(o.peak || 1, t + Math.max(att, dur - rel));
        env.gain.linearRampToValueAtTime(0, t + dur);
        if (o.trem) {
            const tr = ctx.createOscillator(); tr.frequency.value = o.trem[0];
            const tg = ctx.createGain(); tg.gain.value = o.trem[1];
            const mid = ctx.createGain(); mid.gain.value = 1 - o.trem[1];
            tr.connect(tg).connect(mid.gain); tr.start(t); tr.stop(t + dur + 0.1);
            node.connect(mid); node = mid;
        }
        node.connect(env).connect(dest);
        if (o.f2) {
            const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = o.f2; f2.Q.value = o.q2 || 3;
            const g2 = ctx.createGain(); g2.gain.value = o.g2 || 0.5;
            osc.connect(f2).connect(g2).connect(env);
        }
        osc.start(t); osc.stop(t + dur + 0.05);
    }
    // filtered noise: a breath, a snort, a scratch
    noise(dest, t, dur, freq, q, gain, type = 'bandpass', to = 0) {
        const A = this.A, ctx = A.ctx;
        const s = ctx.createBufferSource(); s.buffer = A.noiseBuf;
        const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
        if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.01, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(f).connect(g).connect(dest);
        s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
    }
    chirp(dest, t, f0, f1, dur, gain) {
        const ctx = this.A.ctx;
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.15); g.gain.linearRampToValueAtTime(0, t + dur);
        o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.02);
    }

    call(kind, gain, pan = 0, size = 1) {
        const A = this.A;
        if (!A.ok || gain < 0.01) return;
        const t = A.now() + 0.01, r = () => Math.random();
        const k = 1 / Math.max(0.5, size);
        const d = this.out(Math.min(1, gain) * 0.55, pan);
        switch (kind) {
            case 'bark': {
                const n = 1 + Math.floor(r() * 3);
                for (let i = 0; i < n; i++) {
                    const at = t + i * (0.22 + r() * 0.1), f = (380 + r() * 160) * k;
                    this.voiced(d, at, [[0, f * 0.8], [0.03, f * 1.25], [0.13, f * 0.7]], { f1: 1100 * k, q1: 1.4, f2: 2400 * k, g2: 0.4, env: [0.006, 0.07], peak: 0.9 });
                    this.noise(d, at, 0.1, 1500 * k, 1, 0.35);
                }
                break;
            }
            case 'moo': {
                const f = (105 + r() * 30) * k, L = 1.1 + r() * 0.6;
                this.voiced(d, t, [[0, f], [L * 0.3, f * 1.25], [L * 0.8, f * 1.15], [L, f * 0.85]], { f1: 320, f1to: 750, q1: 1.2, f2: 1100, g2: 0.25, env: [0.15, 0.35], peak: 1 });
                break;
            }
            case 'neigh': {
                const f = (620 + r() * 120) * k;
                this.voiced(d, t, [[0, f * 1.3], [0.3, f * 1.1], [0.9, f * 0.7], [1.3, f * 0.45]], { f1: 1400, q1: 1.5, vib: [11, 120], env: [0.04, 0.4], peak: 0.7 });
                this.noise(d, t + 1.1, 0.35, 700, 0.8, 0.25);
                break;
            }
            case 'baa': case 'bleat': {
                const f = (kind === 'bleat' ? 360 : 260) * k * (0.9 + r() * 0.2), L = 0.55 + r() * 0.3;
                this.voiced(d, t, [[0, f * 1.1], [L * 0.4, f], [L, f * 0.85]], { f1: 1200, q1: 1.5, f2: 2600, g2: 0.3, trem: [kind === 'bleat' ? 28 : 22, 0.7], env: [0.03, 0.15], peak: 0.8 });
                break;
            }
            case 'oink': case 'grunt': {
                const n = 1 + Math.floor(r() * 3), f = (kind === 'grunt' ? 85 : 130) * k;
                for (let i = 0; i < n; i++) {
                    const at = t + i * (0.18 + r() * 0.1);
                    this.voiced(d, at, [[0, f * 1.2], [0.12, f * 0.8]], { type: 'square', f1: 600, q1: 1.2, env: [0.01, 0.06], peak: 0.8 });
                    this.noise(d, at, 0.12, 400, 1.2, 0.4, 'bandpass');
                }
                break;
            }
            case 'cluck': {
                const n = 2 + Math.floor(r() * 4);
                for (let i = 0; i < n; i++) {
                    const at = t + i * (0.09 + r() * 0.12), f = 380 + r() * 120;
                    this.voiced(d, at, [[0, f], [0.05, f * 1.4], [0.07, f]], { f1: 1500, q1: 2, env: [0.005, 0.03], peak: 0.7 });
                }
                break;
            }
            case 'gull': {
                const n = 2 + Math.floor(r() * 3);
                for (let i = 0; i < n; i++) {
                    const at = t + i * (0.3 + r() * 0.1), f = 1500 + r() * 300;
                    this.voiced(d, at, [[0, f * 0.8], [0.06, f * 1.2], [0.3, f * 0.6]], { f1: 1800, q1: 1.6, f2: 3200, g2: 0.4, env: [0.02, 0.12], peak: 0.6 });
                }
                break;
            }
            case 'song': {
                const n = 4 + Math.floor(r() * 6), base = 2800 + r() * 1800;
                let at = t;
                for (let i = 0; i < n; i++) {
                    const f0 = base * (0.8 + r() * 0.6), f1 = f0 * (0.7 + r() * 0.7), dur = 0.04 + r() * 0.07;
                    this.chirp(d, at, f0, f1, dur, 0.35);
                    at += dur + 0.015 + r() * 0.05;
                }
                break;
            }
            case 'coo': {
                const f = 330 + r() * 60;
                this.voiced(d, t, [[0, f], [0.15, f * 1.15], [0.32, f]], { type: 'triangle', f1: 450, q1: 1, env: [0.04, 0.1], peak: 0.7 });
                this.voiced(d, t + 0.4, [[0, f * 0.95], [0.3, f * 0.85], [0.6, f * 0.8]], { type: 'triangle', f1: 420, q1: 1, trem: [18, 0.4], env: [0.05, 0.2], peak: 0.6 });
                break;
            }
            case 'wings': {
                // wing claps: sharp dry slaps, quickly, then a rush of air
                const n = 8 + Math.floor(r() * 8);
                for (let i = 0; i < n; i++) this.noise(d, t + i * (0.03 + r() * 0.04), 0.025, 2200 + r() * 1800, 0.9, 0.6, 'bandpass');
                this.noise(d, t, 0.8, 900, 0.5, 0.25, 'lowpass', 400);
                break;
            }
            case 'quack': {
                const n = 2 + Math.floor(r() * 3);
                for (let i = 0; i < n; i++) {
                    const at = t + i * (0.2 + r() * 0.08), f = 240 + r() * 40;
                    this.voiced(d, at, [[0, f * 1.1], [0.14, f * 0.85]], { f1: 1000, q1: 3, f2: 2200, g2: 0.6, env: [0.01, 0.06], peak: 0.8 });
                }
                break;
            }
            case 'meow': {
                const f = 480 + r() * 120;
                this.voiced(d, t, [[0, f * 0.9], [0.2, f * 1.5], [0.6, f * 0.9]], { f1: 900, f1to: 1700, q1: 1.6, env: [0.04, 0.2], peak: 0.6 });
                break;
            }
            case 'howl': {
                const f = 520 + r() * 100;
                this.voiced(d, t, [[0, f * 0.8], [0.5, f * 1.4], [1.8, f * 1.3], [2.4, f * 0.9]], { type: 'triangle', f1: 900, q1: 1.2, vib: [5, 40], env: [0.3, 0.6], peak: 0.7 });
                for (let i = 0; i < 3; i++) this.voiced(d, t + 2.6 + i * 0.16, [[0, f * 1.8], [0.08, f * 1.2]], { type: 'triangle', f1: 1400, q1: 1, env: [0.01, 0.04], peak: 0.5 });
                break;
            }
            case 'yip': {
                for (let i = 0; i < 2; i++) this.voiced(d, t + i * 0.2, [[0, 900], [0.06, 1300], [0.12, 800]], { type: 'triangle', f1: 1400, q1: 1.2, env: [0.01, 0.05], peak: 0.6 });
                break;
            }
            case 'hoot': {
                const f = 360 + r() * 40;
                const seq = [0, 0.5, 0.75, 1.3];
                for (const s of seq) this.voiced(d, t + s, [[0, f * 1.05], [0.28, f * 0.92]], { type: 'sine', f1: 420, q1: 0.8, env: [0.05, 0.15], peak: 0.8 });
                break;
            }
            case 'screech': {
                this.voiced(d, t, [[0, 2600], [0.2, 2900], [1.1, 1500]], { f1: 2400, q1: 1.2, vib: [30, 60], env: [0.05, 0.4], peak: 0.5 });
                this.noise(d, t, 1.1, 2600, 1.5, 0.3, 'bandpass', 1600);
                break;
            }
            case 'growl': {
                this.voiced(d, t, [[0, 75 * k], [0.6, 95 * k], [1.4, 65 * k]], { type: 'sawtooth', f1: 300, q1: 0.9, trem: [32, 0.6], env: [0.1, 0.4], peak: 1 });
                this.noise(d, t, 1.4, 260, 0.8, 0.5, 'lowpass');
                break;
            }
            case 'snort': this.noise(d, t, 0.25, 900, 0.9, 0.8, 'bandpass', 500); break;
            case 'squeak': for (let i = 0; i < 2; i++) this.chirp(d, t + i * 0.09, 3800, 4400, 0.05, 0.3); break;
            case 'chitter': for (let i = 0; i < 8; i++) this.noise(d, t + i * 0.045, 0.02, 2800, 3, 0.4); break;
            // an alligator's hiss (world/animals/florida.js)
            case 'hiss': this.noise(d, t, 0.9, 4200, 0.5, 0.5, 'highpass', 2800); this.noise(d, t + 0.05, 0.6, 600, 0.8, 0.25, 'lowpass', 300); break;
            case 'splash': this.noise(d, t, 0.45, 1400, 0.6, 0.8, 'lowpass', 400); this.noise(d, t + 0.05, 0.25, 3500, 0.8, 0.3); break;
            default: break;
        }
    }
}
