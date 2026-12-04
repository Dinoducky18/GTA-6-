// The car radio: nine stations. Three are small bands that play a tune in a key, written
// out as patterns and played by a sequencer on a grid of sixteenth notes (below); six are
// pop and hip-hop stations whose songs are made by the code as it plays (songs.js: dance-pop,
// boom-bap, trap, cloud rap and R&B, bedroom pop, synth-pop; their drums are one-shot buffers
// from kit.js). Still
// synthesized (no audio files), but as instruments rather than beeps: every note has an
// attack and a decay, filters open and close with the note, drums are noise and falling
// sines, the timing swings and is never exactly on the grid, and the band sits in a
// little room reverb.
//   Pier Lounge  jazz lounge in D major, 88 bpm, swung: walking bass, electric piano, vibraphone, brushes
//   Rust Radio   rock in E minor, 126 bpm: overdriven power chords, eighth-note bass, a pentatonic lead
//   Low Tide     chill in F, 76 bpm: soft kick, shaker, held electric piano, upright bass, vibraphone
// (the dial: Neon Daydream FM, Pier Lounge, Rust Radio, Low Tide, Dusty Crates 91.7, Night Shift 808,
// Velvet Haze, Cherry Pillow Radio, Laser Lagoon FM)
// Each station plays its arrangement in a few keys, one song after another (STATIONS[].keys).
//
// It is heard from the car's speakers: small door speakers (no deep bass, a forward
// middle) in the cabin. Now and then the station speaks: an original line from its DJ
// through the browser's speech synthesis, but only with a voice that is on the device
// (nothing goes over the network; a page opened from a file must work offline), else a
// jingle, the station's chord as a sting with a sweep. The music ducks under both.
// Other cars' radios: four bars of each station are rendered once, off the main thread,
// into a loop (makeLoops) that a nearby car plays through its own glass (ambience.js).

import { sharedImpulse, makeNoise, rng32 } from './dsp.js';
import { Band, SONG_STATIONS } from './songs.js';
import { MyMusic } from './mymusic.js';
import { MINI } from '../core/edition.js';
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';

const LOOKAHEAD = 0.8;        // seconds of the song scheduled ahead of the clock (see sequence)
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const PC = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const chord = (root, ...tones) => ({ root: PC[root], tones: tones.map((t) => PC[t]) });

export const STATIONS = [
    SONG_STATIONS[0],
    {
        name: 'Pier Lounge', label: 'Jazz lounge', titles: ['Blue Hour at the Pier'], bpm: 88, style: 'lounge', swing: 0.62, seed: 202, level: 1.7, pitch: 0.85,
        dj: ['Pier Lounge. Slow tunes for slow traffic.', 'This is Pier Lounge, where the bass walks so you do not have to.', 'Pier Lounge. Sit back. The bridge will wait.'],
        form: ['a', 'a', 'b', 'a'], loopFrom: 0,
        progA: [chord('E', 'E', 'G', 'B', 'D'), chord('A', 'A', 'C#', 'E', 'G'), chord('D', 'D', 'F#', 'A', 'C#'), chord('B', 'B', 'D', 'F#', 'A')],
        progB: [chord('G', 'G', 'B', 'D', 'F#'), chord('F#', 'F#', 'A', 'C#', 'E'), chord('E', 'E', 'G', 'B', 'D'), chord('A', 'A', 'C#', 'E', 'G')],
        leadA: [[[0, 76, 3], [6, 79, 2], [10, 78, 6]], [[2, 76, 2], [6, 73, 6], [14, 71, 2]], [[0, 69, 4], [6, 74, 2], [8, 78, 6]], [[0, 76, 2], [4, 74, 2], [6, 71, 8]]],
        leadB: [[[0, 79, 4], [6, 78, 2], [8, 74, 6]], [[0, 73, 4], [6, 76, 2], [8, 69, 6]], [[2, 67, 2], [6, 71, 2], [8, 74, 2], [10, 76, 4]], [[0, 73, 6], [8, 69, 4], [12, 71, 2], [14, 73, 2]]],
    },
    {
        name: 'Rust Radio', label: 'Rock', titles: ['Gravel in the Gearbox'], bpm: 126, style: 'drive', swing: 0, seed: 303, level: 1, pitch: 0.75,
        dj: ['Rust Radio! Loud guitars, no brakes.', 'Rust Radio. If the police are behind you, they are probably fans.', 'This is Rust Radio. Floor it.'],
        form: ['a', 'al', 'bl', 'al'], loopFrom: 0,
        progA: [chord('E', 'E', 'G', 'B'), chord('G', 'G', 'B', 'D'), chord('D', 'D', 'F#', 'A'), chord('A', 'A', 'C#', 'E')],
        progB: [chord('C', 'C', 'E', 'G'), chord('D', 'D', 'F#', 'A'), chord('E', 'E', 'G', 'B'), chord('E', 'E', 'G', 'B')],
        leadA: [[[0, 76, 2], [2, 74, 2], [4, 71, 4], [8, 74, 2], [10, 71, 2], [12, 69, 4]], [[0, 71, 4], [4, 74, 4], [8, 79, 6], [14, 76, 2]], [[0, 74, 2], [2, 76, 2], [4, 74, 4], [8, 69, 4], [12, 71, 4]], [[0, 69, 4], [4, 71, 2], [6, 69, 2], [8, 64, 8]]],
        leadB: [[[0, 72, 8], [8, 76, 8]], [[0, 74, 8], [8, 78, 8]], [[0, 79, 12], [12, 76, 4]], [[0, 71, 6], [6, 67, 2], [8, 64, 8]]],
    },
    {
        name: 'Low Tide', label: 'Chill electronics', titles: ['Salt on the Dashboard', 'Warm Rain, Long Road', 'Lighthouse Lullaby'], bpm: 76, style: 'chill', swing: 0.18, seed: 404, level: 2.9, pitch: 0.95, keys: [0, -2, 3],
        dj: ['Low Tide. Easy listening for the long way home.', 'You found Low Tide. Breathe out, the road will keep.', 'Low Tide, slow and warm, all through the night.'],
        form: ['intro', 'a', 'al', 'b', 'al', 'break'], loopFrom: 1,
        progA: [chord('F', 'F', 'A', 'C', 'E'), chord('E', 'E', 'G', 'B', 'D'), chord('D', 'D', 'F', 'A', 'C'), chord('C', 'C', 'E', 'G', 'B')],
        progB: [chord('A#', 'A#', 'D', 'F', 'A'), chord('A', 'A', 'C', 'E', 'G'), chord('G', 'G', 'A#', 'D', 'F'), chord('C', 'C', 'E', 'G', 'A#')],
        leadA: [[[0, 72, 6], [8, 76, 4], [12, 74, 4]], [[2, 71, 6], [10, 67, 6]], [[0, 69, 4], [4, 72, 4], [8, 77, 8]], [[0, 76, 6], [8, 72, 8]]],
        leadB: [[[0, 74, 8], [8, 77, 8]], [[0, 76, 4], [6, 72, 2], [8, 69, 8]], [[0, 70, 6], [8, 74, 4], [12, 77, 4]], [[0, 76, 12], [12, 72, 4]]],
    },
    SONG_STATIONS[1], SONG_STATIONS[2], SONG_STATIONS[3], SONG_STATIONS[4], SONG_STATIONS[5],
    ...SONG_STATIONS.slice(6),
    // the player's own songs (mymusic.js): always the last station on the dial
    { id: 'mine', name: 'My Music', label: 'Your own songs', mine: true, bpm: 120, seed: 1, level: 1, dj: [], titles: [] },
    // (round 17) a pasted link (game/linkplayer.js: Spotify, YouTube, SoundCloud or an audio file) plays
    // on this station: in a car it goes on playing, and tuning away from it pauses the link
    { id: 'link', name: 'Link', label: 'A pasted link', link: true, bpm: 120, seed: 2, level: 1, dj: [], titles: [] },
];
// (round 21) a city's own lines for the hosts (data/cities/<id>.js `radio`: by station id or name, and `all` for every station)
if (CITYMAP && CITY_DEF.radio) for (const st of STATIONS) {
    if (st.mine || st.link || !st.dj) continue;
    const add = [...(CITY_DEF.radio[st.id] || CITY_DEF.radio[st.name] || []), ...(CITY_DEF.radio.all || [])];
    if (add.length) st.dj = st.dj.concat(add);
}
// the station of the player's own songs (its index is 12, after the made-up stations)
export const MY_STATION = STATIONS.findIndex((s) => s.mine);
// the station of a pasted link (the last one)
export const LINK_STATION = STATIONS.findIndex((s) => s.link);
// a station's songs: the same arrangement in other keys (keys: semitones from the first),
// one song after another, so that a station does not play one tune for ever
for (const st of STATIONS) {
    if (st.song || st.mine || st.link) continue;
    const keys = st.keys || [0];
    const tc = (c, k) => ({ root: (c.root + k + 12) % 12, tones: c.tones.map((t) => (t + k + 12) % 12) });
    const tl = (bars, k) => bars.map((bar) => bar.map(([a, n, l]) => [a, n + k, l]));
    st.songs = keys.map((k) => ({ progA: st.progA.map((c) => tc(c, k)), progB: st.progB.map((c) => tc(c, k)), leadA: tl(st.leadA, k), leadB: tl(st.leadB, k) }));
}
// the old shape of a station (name, bpm, style) is still there; root and prog are gone

// a pitch class at or above a floor note
const above = (pc, floor) => { let n = pc; while (n < floor) n += 12; return n; };

export class Radio {
    constructor(A) {
        this.A = A;
        const ctx = A.ctx;
        this.cur = null;
        this.skipIntro = false;       // the sound test starts eight bars in, where the whole band plays
        this.r = rng32(7);
        this.talkT = 40; this.talking = false; this.lastSt = -1; this.lines = STATIONS.map(() => 0);
        this.pending = [];
        // the band's bus: a car radio's speakers, and a little room; ducked when the DJ talks
        this.bus = ctx.createGain();
        this.out = ctx.createGain(); this.out.connect(A.music);
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 45;
        const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 2200; mid.Q.value = 0.8; mid.gain.value = 1.5;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 11000;
        this.bus.connect(hp).connect(mid).connect(lp).connect(this.out);
        this.lp = lp;                 // (shut for a tune heard through a wall: game/venues.js)
        this.room = ctx.createGain(); this.room.gain.value = 0.2;
        this.bus.connect(this.room);
        A.later(() => {
            if (!ctx.createConvolver) return;
            const conv = ctx.createConvolver(); conv.normalize = false;
            conv.buffer = A.buffer(sharedImpulse(ctx.sampleRate, 0.9, 77, { rt60: 0.7, bright: 7000, dark: 1800, pre: 0.006 }));
            this.room.connect(conv).connect(this.out);
        });
        this.loops = null;
        // (not in the Mini edition: the stations' loops that other cars play through their glass were rendered with a
        // radio, a band and their reverbs each, about a hundred MB of the browser's sound memory)
        if (!A.offline && !A.stub && !MINI) A.later(() => { this.makeLoops(); });
        // an echo for the arpeggio and the lead
        this.echoIn = ctx.createGain();
        this.echo = ctx.createDelay(1.5); this.echo.delayTime.value = 0.43;
        const fb = ctx.createGain(); fb.gain.value = 0.36;
        const dark = ctx.createBiquadFilter(); dark.type = 'lowpass'; dark.frequency.value = 2600;
        const wet = ctx.createGain(); wet.gain.value = 0.32;
        this.echoIn.connect(this.bus);
        this.echoIn.connect(this.echo); this.echo.connect(dark).connect(fb).connect(this.echo);
        dark.connect(wet).connect(this.bus);
        // the guitar amplifier: every string goes through the same overdrive and cabinet
        this.amp = ctx.createGain(); this.amp.gain.value = 2.2;
        const drive = ctx.createWaveShaper(); drive.curve = A.distCurve(10);
        const cabHp = ctx.createBiquadFilter(); cabHp.type = 'highpass'; cabHp.frequency.value = 110;
        const cabLp = ctx.createBiquadFilter(); cabLp.type = 'lowpass'; cabLp.frequency.value = 3400; cabLp.Q.value = 0.8;
        const cabMid = ctx.createBiquadFilter(); cabMid.type = 'peaking'; cabMid.frequency.value = 1700; cabMid.Q.value = 1; cabMid.gain.value = 5;
        const ampOut = ctx.createGain(); ampOut.gain.value = 0.26;
        this.amp.connect(drive).connect(cabHp).connect(cabMid).connect(cabLp).connect(ampOut).connect(this.bus);
        // the pop and hip-hop stations' band (songs.js): wired to the bus only while one of them plays
        this.band = new Band(this);
        // My Music: the player's own files come in here (an <audio> element: mymusic.js). Records
        // are mastered far louder than the stations made here: brought down to sit with them
        this.mineIn = ctx.createGain(); this.mineIn.gain.value = 0.3;
        this.mineIn.connect(this.bus);
        this.mine = A.offline || A.stub ? null : new MyMusic(A, this);
        // (round 17) a pasted audio file's sound, when its server allows it (CORS), comes in here
        // (game/linkplayer.js): the same speakers, room, ducking and Music volume as My Music
        this.linkIn = ctx.createGain(); this.linkIn.gain.value = 0.3;
        this.linkIn.connect(this.bus);
        this.linkText = null;         // () => the title of the link playing (set by the link player)
    }

    // Called every frame while the radio plays: schedule the steps that are due soon.
    sequence(st) {
        const A = this.A, now = A.now();
        const spb = 60 / st.bpm / 4;                       // a sixteenth note
        if (st !== this.cur) {
            this.cancelPending();
            this.cur = st; A.nextBeat = 0;
            this.r = rng32(st.seed);
            this.echo.delayTime.setTargetAtTime(spb * 3, now, 0.05);     // a dotted eighth
            this.bus.gain.setTargetAtTime(st.level, now, 0.05);          // the stations are about equally loud
            if (st.song) this.band.switchTo(st);
            if (this.mine && !st.mine) this.mine.quiet();
        }
        // the player's own songs: no sequencer, the <audio> element plays (nextBeat marks it as on)
        if (st.mine) { A.nextBeat = 1; if (this.mine) this.mine.frame(); return; }
        // a pasted link: its own player plays (game/linkplayer.js), nothing to schedule here
        if (st.link) { A.nextBeat = 1; return; }
        if (A.nextBeat <= 0) {
            // tuning in
            if (A.offline || this.skipIntro) { A.nextBeat = now + 0.06; A.beat = this.skipIntro ? 128 : 0; }
            else {
                if (st.epoch === undefined) st.epoch = now - (60 + 240 * A.rnd());      // on air for a while already
                const b = Math.ceil((now + 0.06 - st.epoch) / spb);
                A.beat = b; A.nextBeat = st.epoch + b * spb;
            }
        } else if (A.nextBeat < now) {
            // a stall longer than the lookahead: skip what was missed (it used to start
            // the song again from its first bar, with the notes that were due all at once)
            const miss = Math.ceil((now + 0.02 - A.nextBeat) / spb);
            A.beat += miss; A.nextBeat += miss * spb;
            this.skipped = (this.skipped || 0) + miss;
        }
        // (scheduled LOOKAHEAD seconds ahead: a slow frame, 60 ms at 17 fps, or a stall of
        // half a second never leaves the band without its next notes)
        while (A.nextBeat < now + (A.offline ? 0.3 : LOOKAHEAD)) {
            this.playStep(st, A.beat, A.nextBeat, spb);
            A.nextBeat += spb;
            A.beat++;
        }
    }
    // Notes scheduled but not started yet are taken back when the station changes or the
    // radio goes off (with the long lookahead they would otherwise play on for a moment).
    cancelPending() {
        const now = this.A.now(), p = this.pending;
        for (let i = 0; i < p.length; i += 2) if (p[i + 1] > now + 0.005) { try { p[i].stop(0); } catch (e) { /* already */ } }
        p.length = 0;
    }
    // a source that starts at t (a flat list: source, start, source, start ...)
    hold(src, t) {
        if (this.A.offline || this.A.stub) return;
        const p = this.pending;
        if (p.length > 800) {
            const now = this.A.now();
            let k = 0;
            for (let i = 0; i < p.length; i += 2) if (p[i + 1] > now) { p[k++] = p[i]; p[k++] = p[i + 1]; }
            p.length = k;
        }
        p.push(src, t);
    }

    // One sixteenth-note step of a station's arrangement.
    playStep(st, step, t0, spb) {
        if (st.song) { this.band.step(st, step, t0, spb); return; }
        const r = this.r;
        const i = step % 16, bar = Math.floor(step / 16), b4 = bar % 4, sec = Math.floor(bar / 8);
        const form = st.form, n = form.length;
        const kind = form[sec < n ? sec : st.loopFrom + (sec - n) % (n - st.loopFrom)];
        // which song: each pass through the form (after the first) is the next key
        const sg = st.songs[sec < n ? 0 : (1 + Math.floor((sec - n) / (n - st.loopFrom))) % st.songs.length];
        const B = kind === 'b' || kind === 'bl';
        const prog = B ? sg.progB : sg.progA, ch = prog[b4], next = prog[(b4 + 1) % 4];
        const lead = kind.length > 1 && kind[1] === 'l' ? (B ? sg.leadB : sg.leadA)[b4] : kind === 'break' ? sg.leadA[b4] : null;
        const lastBar = bar % 8 === 7;
        // swing: the off-beat arrives late; and nobody plays exactly on the grid
        let t = Math.max(this.A.now() + 0.002, t0 + (r() - 0.5) * 0.006);
        if (st.style === 'lounge') { if (i % 4 === 2) t += st.swing * spb * 0.54; }
        else if (i % 2 === 1) t += st.swing * spb;
        const v = 0.88 + 0.24 * r();

        if (st.style === 'synth') {
            const drums = kind !== 'intro' && kind !== 'break';
            if (drums) {
                if (i === 0 || i === 8 || (i === 10 && b4 % 2 === 1) || (lastBar && i === 14)) this.kick(t, v);
                if (i === 4 || i === 12) this.snare(t, 0.9 * v, 0.2);
                if (lastBar && i >= 12 && i % 2 === 1) this.snare(t, 0.35 + 0.12 * (i - 12), 0.1);
            }
            if (i % 2 === 0) this.hat(t, (i % 4 === 2 ? 0.75 : 0.5) * v, drums && i === 14 && b4 === 3);
            else if (drums && r() < 0.35) this.hat(t, 0.22, false);
            if (kind !== 'intro' && i % 2 === 0) this.synthBass(t, above(ch.root, i % 4 === 2 ? 40 : 28), spb * 1.7, v);
            if (i === 0) this.pad(t, ch, spb * 16, kind === 'break' ? 1.2 : 1);
            // the arpeggio climbs the chord and comes back
            const up = [0, 1, 2, 3, 2, 1][step % 6], tones = ch.tones;
            const an = above(tones[up % tones.length], 64) + (up >= tones.length ? 12 : 0);
            if (kind !== 'break' || i % 2 === 0) this.pluck(t, an, spb * 1.2, (i % 4 === 0 ? 0.9 : 0.6) * v);
            if (lead) for (const [s, note, len] of lead) if (s === i) this.lead(t, note, len * spb, v, 'synth');
        } else if (st.style === 'lounge') {
            // ride: ding, ding-a-ding
            if (i === 0 || i === 4 || i === 6 || i === 8 || i === 12 || i === 14) this.ride(t, (i % 8 === 4 ? 1 : 0.6) * v);
            if (i === 4 || i === 12) { this.hat(t, 0.4, false); this.brush(t, 0.5 * v); }
            if (i === 0 || (i === 10 && b4 === 3)) this.kick(t, 0.35 * v);
            if (lastBar && (i === 10 || i === 14)) this.brush(t, 0.7 * v);
            // walking bass: root, third, fifth, then a step towards the next chord
            if (i % 4 === 0) {
                const beat = i / 4, root = above(ch.root, 36);
                const note = beat === 0 ? root : beat === 1 ? above(ch.tones[1], root) : beat === 2 ? above(ch.tones[2], root) : above(next.root, 36) + (r() < 0.5 ? -1 : 1);
                this.uprightBass(t, note, spb * 3.6, v);
            }
            // the piano comps: a different rhythm in alternate bars
            const comp = b4 % 2 === 0 ? (i === 0 || i === 6 || i === 10) : (i === 2 || i === 8 || i === 14);
            if (comp) {
                const long = i === 0 || i === 8;
                for (let k = 0; k < ch.tones.length; k++) this.epiano(t + 0.006 * k, above(ch.tones[(k + 1) % ch.tones.length], 55), (long ? 5 : 1.6) * spb, (long ? 0.8 : 0.6) * v);
            }
            for (const [s, note, len] of (B ? sg.leadB : sg.leadA)[b4]) if (s === i) this.vibes(t, note, len * spb, v);
        } else if (st.style === 'chill') {
            // a soft kick, a rim on four, a shaker, warm chords held, a vibraphone tune
            const beat = kind !== 'intro';
            if (beat && (i === 0 || (i === 10 && b4 % 2 === 1))) this.kick(t, 0.5 * v);
            if (beat && i === 12) this.brush(t, 0.55 * v);
            if (i % 2 === 0) this.hat(t, (i % 4 === 2 ? 0.32 : 0.18) * v, false);
            if (i === 0) this.pad(t, ch, spb * 16, 0.8);
            if (i === 0 || (i === 8 && b4 % 2 === 0)) for (let k = 0; k < ch.tones.length; k++) this.epiano(t + 0.012 * k, above(ch.tones[k], 57), spb * 7, 0.55 * v);
            if (beat && (i === 0 || i === 6 || i === 10)) this.uprightBass(t, above(i === 10 ? ch.tones[2] : ch.root, 36), spb * (i === 0 ? 5 : 3.5), 0.8 * v);
            if (lead) for (const [s, note, len] of lead) if (s === i) this.vibes(t, note, len * spb, 0.85 * v);
        } else if (st.style === 'house') {
            // four on the floor, the open hat on the off-beat, a clap, an off-beat bass, chord stabs in the echo
            const drums = kind !== 'intro' && kind !== 'break';
            if (drums && i % 4 === 0) this.kick(t, 1.05 * v);
            if (kind !== 'break' && i % 4 === 2) this.hat(t, 0.6 * v, true);
            if (i % 2 === 1 && kind !== 'intro') this.hat(t, 0.2, false);
            if (drums && (i === 4 || i === 12)) { this.snare(t, 0.7 * v, 0.12); this.brush(t, 0.6 * v); }
            if (kind !== 'intro' && i % 4 === 2) this.synthBass(t, above(ch.root, 33), spb * 1.4, 1.1 * v);
            if (i === 3 || i === 6 || i === 10 || (i === 14 && b4 === 3)) for (const pc of ch.tones) this.pluck(t, above(pc, 62), spb * 1.1, 0.55 * v);
            if (kind === 'break' && i === 0) this.pad(t, ch, spb * 16, 1.3);
            if (lead) for (const [s, note, len] of lead) if (s === i) this.lead(t, note, len * spb, 0.8 * v, 'synth');
        } else {
            if (i === 0 && bar % 8 === 0) this.crash(t, 0.8);
            if (i === 0 || i === 8 || i === 10 || (i === 6 && b4 % 2 === 1)) this.kick(t, 1.05 * v);
            if (i === 4 || i === 12) this.snare(t, 1.0 * v, 0.17);
            if (lastBar && i >= 8) { if (i % 2 === 0 || i >= 12) this.tom(t, 180 - 9 * (i - 8), 0.5 + 0.04 * (i - 8)); }
            else if (i % 2 === 0) this.hat(t, (i % 4 === 0 ? 0.7 : 0.5) * v, false);
            const root = above(ch.root, 40);
            if (i % 2 === 0) this.rockBass(t, i === 14 ? above(next.root, 28) + (r() < 0.5 ? -2 : 0) : above(ch.root, 28), spb * 1.8, v);
            // guitar: chugging eighths with the accents in threes; held chords in the B part
            if (B) { if (i === 0 || i === 8) this.guitar(t, root, spb * 7.5, 0.9 * v, false); }
            else if (i % 2 === 0) { const open = i === 0 || i === 6 || i === 12; this.guitar(t, root, spb * (open ? 2.6 : 1.3), (open ? 1 : 0.75) * v, !open); }
            if (lead) for (const [s, note, len] of lead) if (s === i) this.lead(t, note, len * spb, v, 'rock');
        }
    }

    // ---------------------------------------------------------------- the DJ, the jingles
    quiet() { this.hush(); if (this.mine) this.mine.quiet(); }
    hush() {
        const sp = this.A.speech, l = this.djLine;
        if (l && sp && sp.busy(l)) { if (sp.talking === l) sp.stop('radio'); else { const i = sp.q.indexOf(l); if (i >= 0) sp.q.splice(i, 1); } }
        this.djLine = null;
        if (this.talking) this.duck(false);
        this.talking = false;
    }
    duck(on) { const A = this.A; A.set(this.out.gain, on ? 0.35 : 1, on ? 0.15 : 0.6); }

    // Every frame: station is the station playing in the player's car (-1: none).
    update(dt, game, station) {
        const A = this.A;
        if (this.band.on && !(this.cur && this.cur.song)) this.band.off(A.now());
        // My Music pauses the moment its station is not heard (another station, out of the car)
        if (this.mine && this.mine.playing && !(this.cur && this.cur.mine && this.mine.heard())) this.mine.quiet();
        if (station !== this.lastSt) {
            this.hush();
            // a new station says who it is
            if (station >= 0) this.talkT = 1.2;
            this.lastSt = station;
        }
        if (station < 0 || (A.offline && !this.announceOffline)) return;
        if (STATIONS[station] && (STATIONS[station].mine || STATIONS[station].link)) return;          // (no DJ over the player's own songs or a link)
        this.talkT -= dt;
        if (this.talkT <= 0 && !this.talking) {
            this.talkT = 120 + 120 * A.rnd();
            this.announce(station);
        }
    }

    // A line from the DJ if there is a voice on the device, else the jingle. The line
    // waits its turn with everyone else's (speech.js): a DJ never talks over a person.
    announce(k) {
        const st = STATIONS[k], A = this.A, sp = A.speech;
        if (!A.offline && sp && sp.hasVoice()) {          // (a file rendered offline cannot hold speech)
            this.talking = true;
            const line = sp.say(st.dj[this.lines[k]++ % st.dj.length], {
                kind: 'dj', who: `dj${k}`, female: st.female !== undefined ? st.female : k === 1,
                onStart: () => this.duck(true),
                onEnd: () => { if (this.djLine === line) { this.djLine = null; this.talking = false; this.duck(false); } },
            });
            if (line) { this.djLine = line; return 'speech'; }
            this.talking = false;
        }
        this.jingle(k, A.now() + 0.05);
        return 'jingle';
    }
    // A voice that runs on the device itself, in English (never one that goes to a server).
    localVoice() {
        if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return null;
        let list = [];
        try { list = speechSynthesis.getVoices() || []; } catch (e) { return null; }
        return list.find((v) => v.localService && /^en/i.test(v.lang)) || null;
    }
    // The station's sting: its first chord climbing in three notes, a sweep of noise up to
    // it, and the chord held; the band ducks for it.
    jingle(k, t) {
        const A = this.A, ctx = A.ctx, st = STATIONS[k];
        this.duck(true);
        if (st.song) {
            // the pop and hip-hop stations' own sting (songs.js), then the band comes back
            this.band.ident(st, t);
            const end = t + 2.2, g = this.out.gain;
            g.setTargetAtTime(1, end, 0.4); g.nhValue = 1;
            return;
        }
        const ch = st.progA[0];
        const out = A.music;
        const sw = ctx.createBufferSource(); sw.buffer = A.noiseBuf;
        const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.Q.value = 2;
        sf.frequency.setValueAtTime(400, t); sf.frequency.exponentialRampToValueAtTime(7000, t + 0.45);
        const sg = ctx.createGain(); sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(0.06, t + 0.4); sg.gain.setTargetAtTime(0, t + 0.45, 0.05);
        sw.connect(sf).connect(sg).connect(out); sw.start(t, 0.1); sw.stop(t + 0.8);
        A.track(sw, sg, null, t + 0.8);
        const wave = st.style === 'lounge' ? 'sine' : st.style === 'drive' ? 'sawtooth' : 'square';
        ch.tones.slice(0, 3).forEach((pc, i) => {
            const n = above(pc, 60 + (st.style === 'drive' ? -12 : 0)), at = t + 0.42 + i * 0.11;
            A.tone(midi(n), 0.07, 0.9 - i * 0.1, wave, 0, out, at);
            A.tone(midi(n + 12), 0.03, 0.6, 'sine', 0, out, at);
        });
        A.tone(midi(above(ch.root, 36)), 0.12, 1.2, 'triangle', 0, out, t + 0.42);
        // the band comes back once the sting has rung out (in the graph: on time in a file too)
        const end = t + 1.7, g = this.out.gain;
        g.setTargetAtTime(1, end, 0.4); g.nhValue = 1;
    }

    // (other cars play every station but My Music, the last)
    loopCount() { return MY_STATION; }

    // The title of the song on air (the ear is a look-ahead behind the scheduling).
    nowTitle(k) {
        const st = STATIONS[k], A = this.A;
        if (!st) return '';
        if (st.mine) { const m = this.mine, t = m ? m.nowText() : ''; return t && !m.wantPlay ? `${t} (paused)` : t; }
        if (st.link) return this.linkText ? this.linkText() : '';
        const spb = 60 / st.bpm / 4, step = Math.max(0, A.beat - Math.round(LOOKAHEAD / spb)), bar = Math.floor(step / 16);
        // (once a bar: nothing is made every frame)
        if (k === this.tK && bar === this.tBar) return this.tTitle;
        this.tK = k; this.tBar = bar;
        if (st.song) return (this.tTitle = this.band.titleAt(st, step));
        const sec = Math.floor(bar / 8), n = st.form.length;
        const idx = sec < n ? 0 : (1 + Math.floor((sec - n) / (n - st.loopFrom))) % st.songs.length;
        return (this.tTitle = st.titles[idx % st.titles.length]);
    }

    // Four bars of each station, rendered once into a loop for other cars' radios. Off
    // the main thread (an OfflineAudioContext), one station after the other.
    async makeLoops() {
        const OAC = typeof OfflineAudioContext !== 'undefined' ? OfflineAudioContext : (typeof webkitOfflineAudioContext !== 'undefined' ? webkitOfflineAudioContext : null);
        if (!OAC || this.loops) return this.loops;
        const out = [];
        try {
            for (let k = 0; k < this.loopCount(); k++) {
                // (round 15: one station at a time, each when the frame has time to spare: building a station's
                // radio is a few milliseconds of main-thread work, and they came one straight after another)
                await idleMoment();
                out.push(await renderLoop(this.A, k, OAC));
            }
            this.loops = out;
        } catch (e) { this.loops = null; }
        return this.loops;
    }

    // ---------------------------------------------------------------- drums
    noise(t, dur, at = 0.2) {
        const s = this.A.ctx.createBufferSource(); s.buffer = this.A.noiseBuf;
        s.start(t, at + this.r() * 1.2); s.stop(t + dur + 0.03);
        this.A.track(s, s, null, 0); this.hold(s, t);
        return s;
    }
    env(t, peak, attack, decay, hold = 0) {
        const g = this.A.ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack);
        g.gain.setTargetAtTime(0, t + attack + hold, decay);
        return g;
    }
    filter(type, freq, q = 0.7) {
        const f = this.A.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
        return f;
    }
    kick(t, v) {
        const ctx = this.A.ctx, o = ctx.createOscillator();
        o.frequency.setValueAtTime(125, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
        o.connect(this.env(t, 0.55 * v, 0.003, 0.07)).connect(this.bus);
        o.start(t); o.stop(t + 0.5); this.A.track(o, o, null, 0); this.hold(o, t);
        this.noise(t, 0.02).connect(this.filter('lowpass', 3000)).connect(this.env(t, 0.2 * v, 0.001, 0.005)).connect(this.bus);
    }
    snare(t, v, dec) {
        const ctx = this.A.ctx;
        const n = this.noise(t, dec * 4);
        n.connect(this.filter('bandpass', 1900, 0.6)).connect(this.env(t, 0.5 * v, 0.002, dec * 0.55)).connect(this.bus);
        n.connect(this.filter('highpass', 5200)).connect(this.env(t, 0.3 * v, 0.002, dec * 0.4)).connect(this.bus);
        const o = ctx.createOscillator(); o.type = 'triangle';
        o.frequency.setValueAtTime(205, t); o.frequency.exponentialRampToValueAtTime(155, t + 0.06);
        o.connect(this.env(t, 0.3 * v, 0.002, 0.035)).connect(this.bus);
        o.start(t); o.stop(t + 0.3); this.A.track(o, o, null, 0); this.hold(o, t);
    }
    hat(t, v, open) {
        const dec = open ? 0.09 : 0.012;
        const n = this.noise(t, dec * 5 + 0.03);
        n.connect(this.filter('highpass', 7200)).connect(this.env(t, 0.34 * v, 0.001, dec)).connect(this.bus);
    }
    ride(t, v) {
        const n = this.noise(t, 0.9);
        n.connect(this.filter('bandpass', 6200, 1.2)).connect(this.env(t, 0.16 * v, 0.002, 0.16)).connect(this.bus);
        // the stick's ping
        const o = this.A.ctx.createOscillator(); o.frequency.value = 3140 + 60 * this.r();
        o.connect(this.env(t, 0.025 * v, 0.001, 0.05)).connect(this.bus);
        o.start(t); o.stop(t + 0.4); this.A.track(o, o, null, 0); this.hold(o, t);
    }
    brush(t, v) {
        this.noise(t, 0.4).connect(this.filter('bandpass', 1400, 0.5)).connect(this.env(t, 0.2 * v, 0.02, 0.05)).connect(this.bus);
    }
    tom(t, f, v) {
        const o = this.A.ctx.createOscillator();
        o.frequency.setValueAtTime(f * 1.25, t); o.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.18);
        o.connect(this.env(t, 0.5 * v, 0.003, 0.07)).connect(this.bus);
        o.start(t); o.stop(t + 0.5); this.A.track(o, o, null, 0); this.hold(o, t);
        this.noise(t, 0.05).connect(this.filter('bandpass', 900, 1)).connect(this.env(t, 0.12 * v, 0.001, 0.012)).connect(this.bus);
    }
    crash(t, v) {
        const n = this.noise(t, 1.9, 0);
        n.connect(this.filter('highpass', 4200)).connect(this.env(t, 0.16 * v, 0.004, 0.42)).connect(this.bus);
        n.connect(this.filter('bandpass', 3100, 2)).connect(this.env(t, 0.07 * v, 0.004, 0.25)).connect(this.bus);
    }

    // ---------------------------------------------------------------- instruments
    osc(type, note, t, dur, detune = 0) {
        const o = this.A.ctx.createOscillator();
        o.type = type; o.frequency.value = midi(note); o.detune.value = detune;
        o.start(t); o.stop(t + dur);
        // (when a note's sources end they let go of their chain: nothing stays in the graph)
        this.A.track(o, o, null, 0); this.hold(o, t);
        return o;
    }
    // filter that opens with the note and closes again
    sweep(t, from, to, time, q = 1) {
        const f = this.filter('lowpass', from, q);
        f.frequency.setValueAtTime(to, t); f.frequency.setTargetAtTime(from, t, time);
        return f;
    }
    synthBass(t, note, dur, v) {
        const f = this.sweep(t, 220, 1900, 0.07, 3);
        const g = this.env(t, 0.1 * v, 0.004, 0.07, dur * 0.55);
        this.osc('sawtooth', note, t, dur + 0.4).connect(f);
        this.osc('square', note - 12, t, dur + 0.4).connect(f);
        f.connect(g).connect(this.bus);
    }
    pad(t, ch, dur, level) {
        const ctx = this.A.ctx;
        const f = this.filter('lowpass', 700, 0.7);
        f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(1500, t + dur * 0.5); f.frequency.linearRampToValueAtTime(800, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.055 * level, t + 0.35); g.gain.setTargetAtTime(0, t + dur - 0.1, 0.25);
        for (const pc of ch.tones) {
            const n = above(pc, 55);
            this.osc('sawtooth', n, t, dur + 1.2, -7).connect(f);
            this.osc('sawtooth', n, t, dur + 1.2, 8).connect(f);
        }
        f.connect(g).connect(this.bus);
    }
    pluck(t, note, dur, v) {
        const f = this.sweep(t, 500, 3200, 0.05, 2);
        this.osc('square', note, t, dur + 0.3).connect(f);
        f.connect(this.env(t, 0.09 * v, 0.003, 0.06, dur * 0.3)).connect(this.echoIn);
    }
    lead(t, note, dur, v, kind) {
        const ctx = this.A.ctx, rock = kind === 'rock';
        const o = this.osc('sawtooth', note, t, dur + 0.5), o2 = this.osc(rock ? 'sawtooth' : 'square', note, t, dur + 0.5, rock ? 9 : -5);
        // vibrato comes in once the note is held
        const vib = ctx.createOscillator(); vib.frequency.value = 5.4;
        const vd = ctx.createGain(); vd.gain.setValueAtTime(0, t); vd.gain.setTargetAtTime(dur > 0.3 ? 14 : 0, t + 0.16, 0.15);
        vib.connect(vd); vd.connect(o.detune); vd.connect(o2.detune);
        vib.start(t); vib.stop(t + dur + 0.5); this.A.track(vib, vib, null, 0); this.hold(vib, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.012); g.gain.setTargetAtTime(0.7, t + 0.012, 0.1); g.gain.setTargetAtTime(0, t + dur * 0.92, 0.05);
        if (rock) {
            const pre = ctx.createGain(); pre.gain.value = 0.3 * v;
            o.connect(g); o2.connect(g); g.connect(pre).connect(this.amp);
        } else {
            const f = this.sweep(t, 1500, 3800, 0.12, 1.5);
            const out = ctx.createGain(); out.gain.value = 0.1 * v;
            o.connect(f); o2.connect(f); f.connect(g).connect(out).connect(this.echoIn);
        }
    }
    uprightBass(t, note, dur, v) {
        const f = this.sweep(t, 260, 900, 0.05, 1);
        this.osc('triangle', note, t, dur + 0.5).connect(f);
        this.osc('sine', note, t, dur + 0.5).connect(f);
        const g = this.A.ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * v, t + 0.008); g.gain.setTargetAtTime(0.06 * v, t + 0.008, 0.12); g.gain.setTargetAtTime(0, t + dur * 0.8, 0.06);
        f.connect(g).connect(this.bus);
        // the finger on the string
        this.noise(t, 0.02).connect(this.filter('bandpass', 1700, 1)).connect(this.env(t, 0.05 * v, 0.001, 0.006)).connect(this.bus);
    }
    epiano(t, note, dur, v) {
        const ctx = this.A.ctx, g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11 * v, t + 0.006); g.gain.setTargetAtTime(0.04 * v, t + 0.006, 0.25); g.gain.setTargetAtTime(0, t + dur, 0.09);
        this.osc('sine', note, t, dur + 0.6).connect(g);
        const h = ctx.createGain(); h.gain.value = 0.35;
        this.osc('sine', note + 12, t, dur + 0.6, 3).connect(h).connect(g);
        // the tine: a bell-like partial that dies away fast
        this.osc('sine', note + 43, t, 0.3).connect(this.env(t, 0.03 * v, 0.001, 0.035)).connect(this.bus);
        g.connect(this.bus);
    }
    vibes(t, note, dur, v) {
        const ctx = this.A.ctx, g = ctx.createGain();
        const d = Math.max(0.25, dur * 0.5);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.15 * v, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, d);
        this.osc('sine', note, t, d * 6 + 0.2).connect(g);
        // the bar's overtone (four times the fundamental) and the mallet
        this.osc('sine', note + 24, t, 0.6).connect(this.env(t, 0.045 * v, 0.002, 0.07)).connect(this.bus);
        // the motor's slow tremolo
        const trem = ctx.createGain(); trem.gain.value = 0.8;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2;
        const ld = ctx.createGain(); ld.gain.value = 0.2;
        lfo.connect(ld).connect(trem.gain); lfo.start(t); lfo.stop(t + d * 6 + 0.2); this.A.track(lfo, lfo, null, 0); this.hold(lfo, t);
        g.connect(trem).connect(this.bus);
    }
    rockBass(t, note, dur, v) {
        const f = this.sweep(t, 300, 1100, 0.05, 2);
        this.osc('sawtooth', note, t, dur + 0.3).connect(f);
        f.connect(this.env(t, 0.19 * v, 0.004, 0.06, dur * 0.6)).connect(this.bus);
    }
    // a power chord: root, fifth and octave into the amplifier
    guitar(t, root, dur, v, muted) {
        const ctx = this.A.ctx, g = ctx.createGain();
        const peak = (muted ? 0.16 : 0.22) * v;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.004);
        if (muted) g.gain.setTargetAtTime(0, t + 0.004, 0.035);
        else { g.gain.setTargetAtTime(peak * 0.6, t + 0.004, 0.15); g.gain.setTargetAtTime(0, t + dur, 0.04); }
        const f = this.filter('lowpass', muted ? 900 : 4000, 0.7);
        const end = muted ? 0.35 : dur + 0.4;
        for (const [iv, cents] of [[0, -4], [7, 3], [12, 5]]) this.osc('sawtooth', root + iv, t + 0.004 * (iv ? 1 : 0), end, cents).connect(f);
        // the pick
        this.noise(t, 0.02).connect(this.filter('bandpass', 2500, 1)).connect(this.env(t, 0.05 * v, 0.001, 0.004)).connect(g);
        f.connect(g).connect(this.amp);
    }
}

// resolves at a quiet moment of the main thread (or after a second at most)
function idleMoment() {
    return new Promise((res) => {
        if (typeof requestIdleCallback === 'function') requestIdleCallback(() => res(), { timeout: 1000 });
        else setTimeout(res, 50);
    });
}

// Four bars of a station (from bar eight, where the whole band plays) rendered into a
// mono loop at 22.05 kHz. The tail that rings past the end is folded back onto the start,
// so the loop has no seam.
async function renderLoop(A, k, OAC) {
    const st = STATIONS[k], sr = 22050, spb = 60 / st.bpm / 4, steps = 64;
    const len = steps * spb, n = Math.ceil(len * sr), tail = Math.ceil(1.2 * sr);
    const c = new OAC(1, n + tail, sr);
    const buf = (ch) => { const b = c.createBuffer(ch.length, ch[0].length, sr); for (let i = 0; i < ch.length; i++) b.getChannelData(i).set(ch[i]); return b; };
    const stub = {
        ctx: c, stub: true, offline: true, nextBeat: 0, beat: 0,
        noiseBuf: buf([makeNoise(sr, 2, 'white', 11)]), music: c.destination,
        later: (fn) => fn(), buffer: buf, distCurve: (kk) => A.distCurve(kk), now: () => 0, track() {},
    };
    const R = new Radio(stub);
    await idleMoment();
    R.r = rng32(st.seed);
    R.bus.gain.value = st.level;
    R.echo.delayTime.value = spb * 3;
    let from = 128;
    if (st.song) { R.band.switchTo(st); from = R.band.loopStep(st); }
    // (r15 polish: the notes are laid out eight steps at a time, each lot at a quiet moment of the main thread:
    // all 64 at once was a 25-30 ms task in play; nothing is rendered before startRendering, so nothing changes)
    for (let s = 0; s < steps; s++) {
        if (s > 0 && s % 8 === 0) await idleMoment();
        R.playStep(st, from + s, 0.01 + s * spb, spb);
    }
    const r = (await c.startRendering()).getChannelData(0);
    const out = A.ctx.createBuffer(1, n, sr), d = out.getChannelData(0);
    d.set(r.subarray(0, n));
    for (let i = 0; i < tail && i < n; i++) d[i] += r[n + i];
    return out;
}
