// The new radio stations: pop and hip-hop, written by the code as it plays (no samples, no
// recordings, no tune or lyric of anyone else's: the chord moves are the common ones of each
// genre, the melodies are drawn from the scale by a seeded walk, and every name is made up).
//
//   Neon Daydream FM    dance-pop      124 bpm  A-flat major  four on the floor, pumping synths, a build and a drop
//   Dusty Crates 91.7   boom-bap       91 bpm   F minor       swung hats, dusty kick and snare, Rhodes stabs, a flow
//   Night Shift 808     trap           140 bpm  F-sharp minor half-time, 808 slides, hat rolls, bells, dark pads
//   Velvet Haze         cloud / R&B    74 bpm   E-flat minor  slow, wide, sung hooks, a soft 808
//   Cherry Pillow Radio bedroom pop    100 bpm  D major       a soft drum machine, warm chords, a hummed tune
//   Laser Lagoon FM     synth-pop      110 bpm  E minor        arpeggios, a gated snare, a detuned lead
//
// How a song is made (buildSong): the station's form (intro, verse, pre-chorus, chorus,
// bridge, outro, in bars) and a few chord loops per section are drawn by a seeded generator,
// one song after another (each with its own key, loops, melody and rhythm of the flow), then
// every bar is laid out with its chord voiced close to the last one, its melody (a two-bar motif
// carried over the chords) and, for the rap stations, its flow: a rhythm of syllables with a
// pitch and a vowel, the last of each line rhyming with the others. The genre's arranger (gPop,
// gBoom ...) then plays one sixteenth note at a time: drums as one-shot buffers (kit.js),
// chords, bass and tune as short-lived oscillators, voices as a saw wave through three
// formant filters ("ooh", "ah", "hey" and a flow of syllables without words).
//
// What it costs: nothing per frame beyond the step that is due (a few notes, a handful of nodes
// each, made 0.8 s ahead of the clock and let go when they end). The buffers are made in small
// pieces after start-up (Radio.later), the songs on first use, one at a time.

import { sharedImpulse, rng32 } from './dsp.js';
import { KIT_ORDER, makeSound, BASE808 } from './kit.js';
import { NEW_STATIONS, NEW_MIX, NEW_GEN, NEW_KICK } from './songs_new.js';

const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
const hashf = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11];
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ---------------------------------------------------------------- the stations
// A form is a list of [section, bars]. Chord loops are scale degrees (0 = I or i; 'V' is a major dominant
// in a minor key). `rhythms` are the tune's bars as [step, length] in sixteenths.
const RH_POP = [[[0, 3], [3, 3], [6, 2], [8, 4], [12, 4]], [[0, 2], [2, 2], [4, 2], [6, 2], [8, 6], [14, 2]], [[0, 4], [4, 2], [6, 2], [8, 2], [10, 2], [12, 4]], [[2, 2], [4, 4], [8, 2], [10, 2], [12, 4]], [[0, 6], [6, 2], [8, 3], [11, 1], [12, 4]]];
const RH_SOFT = [[[0, 4], [4, 4], [8, 6], [14, 2]], [[2, 2], [4, 2], [8, 4], [12, 4]], [[0, 6], [6, 2], [8, 8]], [[0, 2], [2, 2], [4, 4], [8, 4], [12, 4]]];
const RH_ARP = [[[0, 2], [3, 2], [6, 2], [8, 4], [12, 2], [14, 2]], [[0, 4], [4, 2], [6, 2], [8, 2], [10, 2], [12, 4]], [[0, 3], [3, 3], [6, 4], [10, 2], [12, 4]]];
const RH_BELL = [[[0, 2], [3, 2], [6, 2], [10, 2], [12, 3]], [[0, 3], [3, 3], [6, 2], [10, 3]], [[0, 2], [2, 2], [4, 2], [8, 2], [11, 2], [14, 2]]];
const RH_HAZE = [[[0, 6], [6, 2], [8, 8]], [[2, 4], [8, 4], [12, 4]], [[0, 4], [6, 4], [10, 6]], [[0, 8], [8, 4], [12, 4]]];
const RH_BOOM = [[[0, 2], [4, 2], [8, 3], [12, 2]], [[2, 2], [6, 2], [10, 4]], [[0, 4], [8, 4]]];
// flows: syllables as [step, length]; fractions are triplets
const T = 2 / 3;
const FLOW_BOOM = [
    [[0, 1], [1, 1], [2, 2], [4, 1], [5, 1], [6, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 2], [14, 2]],
    [[0, 2], [2, 1], [3, 1], [4, 2], [6, 1], [7, 1], [8, 2], [10, 1], [11, 1], [12, 1], [13, 1], [14, 1], [15, 1]],
    [[1, 1], [2, 1], [3, 1], [4, 2], [6, 2], [8, 1], [9, 1], [10, 2], [12, 1], [13, 1], [14, 2]],
    [[0, 1], [2, 1], [3, 1], [4, 1], [6, 1], [7, 1], [8, 2], [11, 1], [12, 1], [13, 1], [14, 1], [15, 1]],
    [[0, 3], [3, 1], [4, 2], [6, 2], [8, 2], [10, 2], [12, 3]],
];
const FLOW_TRAP = [
    [[0, 1], [1, T], [1 + T, T], [1 + 2 * T, T], [3, 1], [4, 2], [6, 1], [7, 1], [8, 2], [10, 1], [11, T], [11 + T, T], [11 + 2 * T, T], [13, 1], [14, 2]],
    [[0, 2], [2, 1], [3, 1], [4, T], [4 + T, T], [4 + 2 * T, T], [6, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 2], [14, 1], [15, 1]],
    [[1, 1], [2, 1], [3, 1], [4, 2], [6, 1], [7, T], [7 + T, T], [7 + 2 * T, T], [9, 1], [10, 2], [12, 1], [13, 1], [14, 2]],
    [[0, 1], [1, 1], [2, 2], [4, 1], [5, 1], [6, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 2], [14, 2]],
];
const FLOW_HAZE = [[[0, 3], [3, 2], [6, 2], [8, 3], [11, 2], [13, 3]], [[2, 2], [4, 2], [6, 2], [8, 4], [12, 3]], [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]]];

export const SONG_STATIONS = [
    {
        id: 'pop', name: 'Neon Daydream FM', label: 'Dance-pop', genre: 'pop', style: 'song', bpm: 124, swing: 0.03, seed: 1101, level: 1.4, mode: 'major', root: 8, ext: 0, female: true,
        keys: [0, 2, -3, 3, -1], rhythms: RH_POP, melLo: 64, melHi: 80,
        forms: [
            [['intro', 4], ['verse', 8], ['pre', 4], ['chorus', 8], ['verse', 8], ['pre', 4], ['chorus', 8], ['bridge', 4], ['chorus', 8], ['outro', 4]],
            [['intro', 4], ['chorus', 4], ['verse', 8], ['pre', 4], ['chorus', 8], ['bridge', 8], ['pre', 2], ['chorus', 8], ['outro', 4]],
        ],
        progs: { verse: [[5, 3, 0, 4], [0, 4, 5, 3], [5, 2, 3, 4]], pre: [[3, 4, 5, 4], [1, 3, 4, 4], [3, 2, 1, 4]], chorus: [[0, 4, 5, 3], [3, 0, 4, 5], [5, 3, 0, 4], [0, 5, 3, 4]], bridge: [[5, 4, 3, 4], [3, 5, 0, 4]] },
        titles: ['Glitter Parking Lot', 'Confetti Elevator', 'Sunscreen Heart', 'Roller Rink Rewind', 'Lemonade Static'],
        dj: ['Neon Daydream FM! All hits, all sparkle, no brakes.', 'You are glowing with Neon Daydream FM. Turn it up and tell your friends.', 'Neon Daydream, the station that makes red lights feel like a party.', 'That was a banger, and the next one is even bigger. Stay sparkly, Port Meridian.'],
        ident: { notes: [0, 4, 7, 12, 16], vowel: 'a' },
    },
    {
        id: 'boom', name: 'Dusty Crates 91.7', label: 'Boom-bap hip-hop', genre: 'boom', style: 'song', bpm: 91, swing: 0.24, seed: 2202, level: 1.4, mode: 'minor', root: 5, ext: 1,
        keys: [0, -2, 3, 5], rhythms: RH_BOOM, melLo: 60, melHi: 76, flows: FLOW_BOOM, rapBase: 47, bassLo: 29,
        forms: [
            [['intro', 2], ['verse', 8], ['hook', 4], ['verse', 8], ['hook', 4], ['bridge', 4], ['hook', 4], ['outro', 2]],
            [['intro', 2], ['hook', 4], ['verse', 8], ['hook', 4], ['verse', 8], ['bridge', 4], ['hook', 8], ['outro', 2]],
        ],
        progs: { verse: [[0, 5, 2, 6], [0, 3, 0, 'V'], [0, 5, 3, 6]], hook: [[3, 6, 0, 0], [5, 6, 0, 0], [0, 6, 5, 'V']], bridge: [[5, 3, 5, 6], [3, 3, 'V', 'V']] },
        titles: ['Cracked Coffee Cup', 'Corner Store Philosophy', 'Subway Grate Sunday', 'Moth in the Streetlight', 'Pocket Lint Poems'],
        dj: ['Dusty Crates, ninety-one seven. Head nod guaranteed.', 'This is Dusty Crates. Beats from the bottom of the box, rhymes from the top of the head.', 'Dusty Crates on the dial. Chill on the corner, nod on the road.', 'Keep it smooth, keep it moving. Dusty Crates.'],
        ident: { notes: [0, 3, 7, 10], vowel: 'o' },
    },
    {
        id: 'trap', name: 'Night Shift 808', label: 'Trap', genre: 'trap', style: 'song', bpm: 140, swing: 0, seed: 3303, level: 1.15, mode: 'minor', root: 6, ext: 0, halfTime: true,
        keys: [0, 2, -2, 5], rhythms: RH_BELL, melLo: 66, melHi: 84, flows: FLOW_TRAP, rapBase: 49, bassLo: 30,
        forms: [
            [['intro', 4], ['verse', 8], ['hook', 8], ['verse', 8], ['hook', 8], ['bridge', 4], ['hook', 8], ['outro', 4]],
            [['intro', 4], ['hook', 4], ['verse', 8], ['hook', 8], ['bridge', 4], ['verse', 8], ['hook', 8], ['outro', 4]],
        ],
        progs: { verse: [[0, 5, 6, 6], [0, 5, 2, 6], [0, 0, 5, 'V']], hook: [[0, 0, 5, 6], [5, 6, 0, 0], [0, 2, 5, 6]], bridge: [[5, 6, 0, 0], [3, 3, 'V', 'V']] },
        titles: ['Parking Garage Palace', 'Neon Cheetah', 'Ice Cream Truck Heist', 'Dark Mode', 'Hoverboard Funeral'],
        dj: ['Night Shift eight oh eight. Bass for the graveyard hours.', 'You are tuned to Night Shift. Turn it up till the mirrors rattle.', 'Night Shift 808, where the hi-hats never clock out.', 'Windows down, bass up. Night Shift, all night.'],
        ident: { notes: [0, 7, 12], vowel: 'ae' },
    },
    {
        id: 'cloud', name: 'Velvet Haze', label: 'Cloud rap and R&B', genre: 'cloud', style: 'song', bpm: 74, swing: 0.06, seed: 4404, level: 1.4, mode: 'minor', root: 3, ext: 2, female: true,
        keys: [0, 3, -2, 5], rhythms: RH_HAZE, melLo: 62, melHi: 80, flows: FLOW_HAZE, rapBase: 55, bassLo: 28,
        forms: [
            [['intro', 2], ['verse', 4], ['hook', 4], ['verse', 4], ['hook', 4], ['bridge', 4], ['hook', 4], ['outro', 2]],
            [['intro', 2], ['hook', 4], ['verse', 4], ['hook', 4], ['bridge', 2], ['verse', 4], ['hook', 8], ['outro', 2]],
        ],
        progs: { verse: [[0, 5, 3, 6], [0, 3, 6, 2], [5, 6, 0, 3]], hook: [[5, 6, 0, 0], [3, 6, 0, 5], [0, 6, 5, 3]], bridge: [[3, 5, 6, 0], [2, 5, 3, 6]] },
        titles: ['Moonroof Season', 'Soft Focus', 'Candle Wax Letter', 'Slow Zoom', 'Cloud Nine Parking'],
        dj: ['Velvet Haze. Slow down, the night is soft.', 'This is Velvet Haze, for the long ride and the longer thoughts.', 'Velvet Haze. All feelings, no hurry.', 'Float a little. You are listening to Velvet Haze.'],
        ident: { notes: [0, 3, 7, 10, 14], vowel: 'u' },
    },
    {
        id: 'indie', name: 'Cherry Pillow Radio', label: 'Bedroom pop', genre: 'indie', style: 'song', bpm: 100, swing: 0.08, seed: 5505, level: 1.4, mode: 'major', root: 2, ext: 0, female: true,
        keys: [0, 5, -2, 3], rhythms: RH_SOFT, melLo: 62, melHi: 78,
        forms: [
            [['intro', 4], ['verse', 8], ['chorus', 8], ['verse', 8], ['chorus', 8], ['bridge', 4], ['chorus', 8], ['outro', 4]],
            [['intro', 2], ['verse', 8], ['pre', 4], ['chorus', 8], ['verse', 8], ['pre', 4], ['chorus', 8], ['bridge', 4], ['chorus', 8], ['outro', 4]],
        ],
        progs: { verse: [[0, 4, 5, 3], [0, 2, 3, 4], [5, 3, 0, 4]], pre: [[3, 4, 3, 4], [1, 4, 1, 4]], chorus: [[3, 0, 4, 5], [0, 4, 5, 3], [3, 4, 2, 5]], bridge: [[5, 3, 0, 4], [1, 3, 4, 0]] },
        titles: ['Sticker on the Window', 'Pillow Fort Weather', 'Text Me When You Land', 'Glitter Pen Diary', 'Kitchen Dancing'],
        dj: ['Cherry Pillow Radio. Songs for singing in the car with the windows up.', 'You found Cherry Pillow. Cozy tunes, big feelings.', 'Cherry Pillow Radio, your friend with the good playlist.', 'Sing along if you know it, and even if you do not.'],
        ident: { notes: [0, 4, 7, 11, 14], vowel: 'u' },
    },
    {
        id: 'synth', name: 'Laser Lagoon FM', label: 'Synth-pop', genre: 'synth', style: 'song', bpm: 110, swing: 0, seed: 6606, level: 1.4, mode: 'minor', root: 4, ext: 0, female: true,
        keys: [0, 3, -2, 5], rhythms: RH_ARP, melLo: 64, melHi: 82,
        forms: [
            [['intro', 4], ['verse', 8], ['pre', 4], ['chorus', 8], ['verse', 8], ['pre', 4], ['chorus', 8], ['bridge', 4], ['chorus', 8], ['outro', 4]],
            [['intro', 4], ['verse', 8], ['chorus', 8], ['bridge', 4], ['verse', 4], ['pre', 4], ['chorus', 8], ['outro', 4]],
        ],
        progs: { verse: [[0, 5, 2, 6], [0, 0, 5, 6], [0, 3, 5, 4]], pre: [[3, 5, 4, 4], [5, 6, 3, 4]], chorus: [[5, 6, 0, 0], [0, 6, 5, 6], [3, 5, 0, 6]], bridge: [[3, 5, 6, 0], [2, 3, 5, 6]] },
        titles: ['Chrome Palm Trees', 'Midnight Arcade', 'Hologram Heart', 'Mirror Ball Motel', 'Dial Tone Dreams'],
        dj: ['Laser Lagoon FM. Synths, sunsets and speed.', 'You are cruising with Laser Lagoon. Set the dial to stun.', 'Laser Lagoon, music from a future that never quite came.', 'Eyes on the road and heart on the dance floor. Laser Lagoon FM.'],
        ident: { notes: [0, 7, 12, 19], vowel: 'a' },
    },
];
// rage, melodic trap and plugg (songs_new.js): stations 9, 10 and 11 on the dial
SONG_STATIONS.push(...NEW_STATIONS);
for (const st of SONG_STATIONS) {
    st.song = true; st.songCount = st.titles.length;
    // the first chord of the first loop, for the station's jingle and for anything that wants a key
    st.tag = `${st.label}, ${st.bpm} bpm`;
}

// ---------------------------------------------------------------- the voice: three formants (Hz) of each vowel
const FORM = { a: [800, 1150, 2900], e: [500, 1800, 2500], i: [300, 2200, 3000], o: [470, 900, 2700], u: [330, 800, 2500], ae: [690, 1700, 2500] };
const VOXK = 6;                  // a voice through narrow filters is quiet: made up here
const VOWELS = ['a', 'e', 'o', 'i', 'u', 'ae'];

// ---------------------------------------------------------------- songs
function degMidi(S, idx) { return S.root + 48 + 12 * Math.floor(idx / 7) + S.scale[((idx % 7) + 7) % 7]; }

// The notes (in semitones above the key's root) of the chord on scale degree d.
function chordSemis(def, scale, d) {
    const n = 3 + (def.ext || 0);
    if (d === 'V') return [7, 11, 14, 17, 21].slice(0, n);
    const out = [];
    for (let k = 0; k < n; k++) { const j = d + 2 * k; out.push(scale[j % 7] + 12 * Math.floor(j / 7)); }
    return out;
}
// Place the chord's notes between lo and hi, each as near as it can to where the last chord's were.
function voiceChord(rootPc, semis, lo, hi, prev) {
    const out = [];
    for (let k = 0; k < semis.length; k++) {
        const pc = (rootPc + semis[k]) % 12;
        const want = prev && prev[k] !== undefined ? prev[k] : lo + (hi - lo) * 0.4 + k * 3;
        let m = pc + 12 * Math.round((want - pc) / 12);
        while (m < lo) m += 12;
        while (m > hi) m -= 12;
        out.push(m);
    }
    return out.sort((a, b) => a - b);
}

export function songLength(def, n) { let s = 0; for (const [, b] of def.forms[n % def.forms.length]) s += b; return s; }

export function buildSong(def, n) {
    const r = rng32(def.seed * 7919 + n * 104729 + 13);
    const scale = def.mode === 'minor' ? MINOR : MAJOR;
    const shift = def.keys[n % def.keys.length], root = ((def.root + shift) % 12 + 12) % 12;
    const form = def.forms[n % def.forms.length];
    const S = { n, def, root, scale, bars: [], title: def.titles[n % def.titles.length], len: 0, flowVowel: VOWELS[Math.floor(r() * 4)] };
    // a chord loop for each kind of section (a different one each song)
    const loops = {};
    for (const k in def.progs) { const pool = def.progs[k]; loops[k] = pool[(n + Math.floor(r() * pool.length)) % pool.length]; }
    const loopFor = (kind) => loops[kind] || (kind === 'intro' || kind === 'outro' ? (loops.chorus || loops.hook || loops.verse) : kind === 'hook' ? loops.chorus : loops.verse);
    // the tune: a two-bar motif for each kind of section; the flow's rhythms
    const motif = {};
    const mk = () => {
        const bars = [];
        for (let j = 0; j < 2; j++) {
            const rh = def.rhythms[Math.floor(r() * def.rhythms.length)];
            let cur = [0, 2, 4, 2][Math.floor(r() * 4)];
            bars.push(rh.map(([s, l], i) => { if (i) cur = clamp(cur + [-2, -1, -1, 0, 1, 1, 2, 3][Math.floor(r() * 8)], -3, 6); return [s, l, cur]; }));
        }
        return bars;
    };
    for (const k of ['verse', 'pre', 'chorus', 'hook', 'bridge', 'intro', 'outro']) motif[k] = mk();
    motif.outro = motif.intro; motif.hook = motif.chorus.map((b) => b.slice());
    let prev = null, prevBass = null, at = 0;
    const flowKind = (b) => { const p = def.flows; return p[Math.floor(hashf(n * 31 + b * 7.7 + def.seed) * p.length)]; };
    form.forEach(([kind, nb], sec) => {
        const loop = loopFor(kind);
        for (let b = 0; b < nb; b++) {
            const d = loop[b % loop.length], semis = chordSemis(def, scale, d), rootPc = (root + semis[0]) % 12;
            const vo = voiceChord(root, semis, 53, 74, prev); prev = vo;
            const base = def.bassLo || 33;
            const bass = base + ((rootPc - base) % 12 + 12) % 12;
            const nd = loop[(b + 1) % loop.length], nsemis = chordSemis(def, scale, nd), nroot = (root + nsemis[0]) % 12;
            const mo = motif[kind] || motif.verse, mm = mo[b % 2];
            // the motif carried over the chord: its notes are scale steps from the chord's root
            const dd = d === 'V' ? 4 : d, lift = (b % 4 >= 2 ? 1 : 0) + (kind === 'chorus' || kind === 'hook' ? 0 : 0);
            const mel = mm.map(([s, l, rel], i) => {
                let idx = 7 + dd + rel + lift;
                if (b % 4 === 3 && i === mm.length - 1) { idx = 7 + dd + [0, 2, -2][(n + b) % 3]; l = Math.max(l, 4); }
                let m = degMidi(S, idx);
                while (m > def.melHi) m -= 12;
                while (m < def.melLo) m += 12;
                return [s, m, l];
            });
            const bar = { sec, kind, b, nb, last: b === nb - 1, idx: at, d, semis, rootPc, vo, bass, nbass: base + ((nroot - base) % 12 + 12) % 12, fifth: base + (((rootPc + 7) - base) % 12 + 12) % 12, mel, flow: null, start: 0 };
            S.bars.push(bar); at++;
        }
    });
    S.len = S.bars.length;
    // the flow: a rhythm of syllables for each verse bar; the last syllable of each line rhymes
    if (def.flows) {
        S.bars.forEach((B) => {
            if (B.kind !== 'verse' && B.kind !== 'hook') return;
            const pat = flowKind(B.idx), rr = rng32(def.seed + B.idx * 17 + n * 3);
            let sy = pat.map((p) => p.slice());
            const lineEnd = B.b % 2 === 1;
            if (B.b % 4 === 3) sy = sy.filter((p) => p[0] < 12);
            if (B.kind === 'hook') sy = sy.filter((p, i) => i % 2 === 0 || p[0] < 4);
            const pit = def.rapBase;
            B.flow = sy.map(([s, l], i) => {
                const last = i === sy.length - 1;
                let p = pit + [-2, -1, 0, 0, 1, 2, 3][Math.floor(rr() * 7)] + (last && lineEnd ? -2 : 0);
                const vowel = last && lineEnd ? S.flowVowel : VOWELS[Math.floor(rr() * VOWELS.length)];
                if (last && lineEnd) l = Math.max(l, 2.5);
                return { s, l, p, vowel, hard: rr() < 0.45, acc: s % 4 === 0 };
            });
        });
    }
    return S;
}

// ---------------------------------------------------------------- the sound set of a genre
// mixer settings: bus levels, the sends (echo, hall), the chord filter, the master's trim
const MIX = {
    pop: { chord: 0.63, bass: 0.41, lead: 0.64, vox: 1.16, drum: 0.51, hallC: 0.18, hallL: 0.3, hallV: 0.5, echoL: 0.22, echoV: 0.2, chordCut: 14000, trim: 1.0, crackle: 0 },
    indie: { chord: 0.65, bass: 0.34, lead: 1.5, vox: 0.54, drum: 0.49, hallC: 0.25, hallL: 0.3, hallV: 0.45, echoL: 0.18, echoV: 0.25, chordCut: 6000, trim: 1.0, crackle: 0 },
    synth: { chord: 0.73, bass: 0.44, lead: 0.4, vox: 1.3, drum: 0.51, hallC: 0.2, hallL: 0.25, hallV: 0.4, echoL: 0.35, echoV: 0.2, chordCut: 12000, trim: 1.0, crackle: 0 },
    boom: { chord: 0.76, bass: 0.52, lead: 2.0, vox: 0.95, drum: 0.41, hallC: 0.1, hallL: 0.1, hallV: 0.2, echoL: 0.08, echoV: 0.12, chordCut: 3200, trim: 1.0, crackle: 0.02 },
    trap: { chord: 0.6, bass: 0.19, lead: 0.96, vox: 2.35, drum: 0.44, hallC: 0.25, hallL: 0.3, hallV: 0.3, echoL: 0.3, echoV: 0.25, chordCut: 5200, trim: 1.0, crackle: 0 },
    cloud: { chord: 0.47, bass: 0.23, lead: 0.9, vox: 0.68, drum: 0.51, hallC: 0.35, hallL: 0.4, hallV: 0.55, echoL: 0.3, echoV: 0.35, chordCut: 5200, trim: 1.0, crackle: 0.012 },
};

Object.assign(MIX, NEW_MIX);

const KICK_OF = { pop: 'kickPop', indie: 'kickSoft', synth: 'kickPop', boom: 'kickBoom', trap: 'kickTrap', cloud: 'kickSoft', ...NEW_KICK };
const pv = (c) => (c === 'x' ? 1 : c === 'X' ? 1.2 : c === 'o' ? 0.6 : c === 'g' ? 0.3 : 0);

export class Band {
    constructor(radio) {
        this.R = radio;
        const A = this.A = radio.A, ctx = this.ctx = A.ctx;
        this.sr = ctx.sampleRate;
        this.B = {};                       // AudioBuffers by name (made a few at a time)
        this.on = false; this.st = null; this.offAt = 0;
        this.force = null;                  // a song to play over and over (the tests)
        const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
        // the buses
        this.drum = g(); this.bass = g(); this.chordIn = g(); this.lead = g(); this.vox = g(); this.fx = g();
        this.duckC = g(); this.duckB = g();                               // sidechain: the chords and the bass dip on every kick
        this.chordLp = ctx.createBiquadFilter(); this.chordLp.type = 'lowpass'; this.chordLp.frequency.value = 14000;
        this.chordIn.connect(this.chordLp).connect(this.duckC);
        this.bass.connect(this.duckB);
        this.mst = g(1);
        this.hp = ctx.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 20; this.hp.Q.value = 0.7;
        this.comp = ctx.createDynamicsCompressor();
        this.comp.threshold.value = -17; this.comp.knee.value = 10; this.comp.ratio.value = 3.5; this.comp.attack.value = 0.006; this.comp.release.value = 0.16;
        this.trim = g(1);
        for (const n of [this.drum, this.duckB, this.duckC, this.lead, this.vox, this.fx]) n.connect(this.mst);
        this.mst.connect(this.hp).connect(this.comp).connect(this.trim);
        // sends: the hall reverb and the radio's echo (dotted eighths)
        this.hallIn = g(1);
        this.sendC = g(0); this.sendL = g(0); this.sendV = g(0); this.sendD = g(0.04);
        this.echoL = g(0); this.echoV = g(0);
        this.chordLp.connect(this.sendC); this.lead.connect(this.sendL); this.vox.connect(this.sendV); this.drum.connect(this.sendD);
        for (const n of [this.sendC, this.sendL, this.sendV, this.sendD]) n.connect(this.hallIn);
        this.lead.connect(this.echoL); this.vox.connect(this.echoV);
        this.echoL.connect(radio.echoIn); this.echoV.connect(radio.echoIn);
        if (ctx.createConvolver) {
            const conv = ctx.createConvolver(); conv.normalize = false;
            const imp = sharedImpulse(this.sr, 1.7, 91, { rt60: 1.4, bright: 6500, dark: 2600, pre: 0.012 });
            conv.buffer = A.buffer(imp);
            const wet = g(0.55);
            this.hallIn.connect(conv).connect(wet).connect(this.mst);
        }
        this.vin = null; this.vinG = g(0); this.vinG.connect(this.mst);
        this.last808 = null;
        // the kit: one buffer a job (so that no frame is held for long)
        for (const name of KIT_ORDER) A.later(() => this.load(name));
        // the songs of every new station, one a job
        if (!A.stub) for (const st of SONG_STATIONS) for (let n = 0; n < st.songCount; n++) A.later(() => this.song(st, n));
    }

    load(name) {
        if (this.B[name]) return this.B[name];
        const x = makeSound(this.sr, name), b = this.ctx.createBuffer(1, x.length, this.sr);
        b.getChannelData(0).set(x);
        return (this.B[name] = b);
    }

    // ------------------------------------------------------------ the song at a step
    song(st, n) {
        const c = st.cache || (st.cache = []);
        return c[n] || (c[n] = buildSong(st, n));
    }
    // which song, which bar, which step of the bar
    pos(st, step) {
        const bar = Math.floor(step / 16), i = step - bar * 16;
        let total = st.cycle;
        if (!total) { total = 0; st.lens = []; for (let n = 0; n < st.songCount; n++) { st.lens.push(songLength(st, n)); total += st.lens[n]; } st.cycle = total; }
        let p = bar % total, n = 0;
        if (this.force !== undefined && this.force !== null) { n = this.force % st.songCount; p = bar % st.lens[n]; }
        else while (p >= st.lens[n]) { p -= st.lens[n]; n++; }
        const S = this.song(st, n);
        return { S, B: S.bars[p], i, n, p };
    }
    // the title of the song playing at a step (the ear is behind the scheduling by the look-ahead)
    titleAt(st, step) { return this.pos(st, Math.max(0, step)).S.title; }
    // the step where a loop for other cars' radios starts: the first chorus of the first song
    loopStep(st) {
        const S = this.song(st, 0);
        const B = S.bars.find((b) => b.kind === 'chorus' || b.kind === 'hook') || S.bars[0];
        return B.idx * 16;
    }

    // ------------------------------------------------------------ on and off
    // Wire the band to the radio's bus and set its mix for a station.
    switchTo(st) {
        const R = this.R, ctx = this.ctx, now = this.A.now();
        const M = MIX[st.genre];
        if (!this.on) {
            this.trim.connect(R.bus); this.on = true;
            if (!this.vin && M.crackle >= 0) {
                const b = this.load('vinyl'), s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.vinG); s.start(0, this.A.offline ? 0.3 : Math.random() * 2);
                this.vin = s;
            }
        }
        this.offAt = 0;
        const set = (n, v) => { n.gain.cancelScheduledValues(now); n.gain.setTargetAtTime(v, now, 0.03); };
        set(this.chordIn, M.chord); set(this.bass, M.bass); set(this.lead, M.lead); set(this.vox, M.vox); set(this.drum, M.drum);
        set(this.sendC, M.hallC); set(this.sendL, M.hallL); set(this.sendV, M.hallV); set(this.echoL, M.echoL); set(this.echoV, M.echoV);
        set(this.vinG, M.crackle); set(this.trim, M.trim);
        this.duckC.gain.cancelScheduledValues(now); this.duckC.gain.value = 1;
        this.duckB.gain.cancelScheduledValues(now); this.duckB.gain.value = 1;
        this.hp.frequency.cancelScheduledValues(now); this.hp.frequency.value = 20;
        this.chordLp.frequency.setTargetAtTime(M.chordCut, now, 0.03);
        this.last808 = null;
    }
    // Not the radio's station any more: let go of the radio's bus (after a moment, in case it comes back).
    off(now) {
        if (!this.on) return;
        if (!this.offAt) this.offAt = now + 3;
        else if (now > this.offAt) {
            try { this.trim.disconnect(); } catch (e) { /* already */ }
            if (this.vin) { try { this.vin.stop(); } catch (e) { /* already */ } this.vin = null; }
            this.on = false; this.offAt = 0;
        }
    }

    // ------------------------------------------------------------ the voices
    // one-shot buffer: a source and a gain
    hit(name, t, v, dest, rate = 1, off = 0) {
        const b = this.B[name];
        if (!b || v <= 0.001) return null;
        const ctx = this.ctx, s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = b; if (rate !== 1) s.playbackRate.value = rate;
        g.gain.value = v; s.connect(g).connect(dest);
        s.start(t, off);
        this.A.track(s, s, null, 0); this.R.hold(s, t);
        return { s, g };
    }
    // the sidechain: the chords and the bass dip as the kick lands and swell back
    duck(t, depth = 0.35, rel = 0.16, bassToo = true) {
        const f = (p) => { p.setTargetAtTime(depth, t - 0.003, 0.004); p.setTargetAtTime(1, t + 0.02, rel / 3); };
        f(this.duckC.gain); if (bassToo) f(this.duckB.gain);
    }
    // an oscillator for a note
    o(type, n, t, dur, det = 0) { return this.R.osc(type, n, t, dur, det); }
    // filter-swept note chain: osc list -> lowpass that opens and closes -> envelope -> dest
    chain(t, dur, o) {
        const R = this.R, f = R.filter('lowpass', o.cut1 || 1200, o.q || 1);
        f.frequency.setValueAtTime(o.cut0 || 3000, t); f.frequency.setTargetAtTime(o.cut1 || 1200, t, o.fdec || 0.1);
        const g = this.ctx.createGain(), pk = o.v;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + (o.atk || 0.004));
        if (o.sus !== undefined) g.gain.setTargetAtTime(pk * o.sus, t + (o.atk || 0.004), o.dec || 0.1);
        g.gain.setTargetAtTime(0, t + dur, o.rel || 0.05);
        f.connect(g).connect(o.dest);
        return f;
    }
    // chords: a few detuned saws a note (supersaw), as a stab, a pad, a pluck
    synthChord(t, notes, dur, o) {
        const f = this.chain(t, dur, o), det = o.det || [-12, 0, 12];
        for (const n of notes) for (const d of det) this.o(o.wave || 'sawtooth', n, t, dur + (o.rel || 0.05) * 6 + 0.05, d).connect(f);
    }
    pluck(t, n, dur, v, dest, o = {}) {
        const f = this.chain(t, dur, { v, dest, cut0: o.cut0 || 3600, cut1: o.cut1 || 700, fdec: 0.05, q: 2, atk: 0.003, sus: 0.15, dec: 0.07, rel: 0.04 });
        this.o('sawtooth', n, t, dur + 0.3).connect(f);
        this.o(o.wave2 || 'square', n, t, dur + 0.3, 6).connect(f);
    }
    rhodes(t, n, dur, v, dest) {
        const ctx = this.ctx, g = ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setTargetAtTime(v * 0.42, t + 0.004, 0.22); g.gain.setTargetAtTime(0, t + dur, 0.09);
        this.o('sine', n, t, dur + 0.7).connect(g);
        const h = ctx.createGain(); h.gain.setValueAtTime(0.5, t); h.gain.setTargetAtTime(0.05, t, 0.09);
        this.o('sine', n + 12, t, dur + 0.7, 4).connect(h).connect(g);
        const tine = ctx.createGain(); tine.gain.setValueAtTime(0.16, t); tine.gain.setTargetAtTime(0, t, 0.03);
        this.o('sine', n + 31, t, 0.3).connect(tine).connect(g);
        g.connect(dest);
    }
    bell(t, n, dur, v, dest) {
        const ctx = this.ctx, f = hz(n), c = this.o('sine', n, t, dur + 0.5);
        const m = ctx.createOscillator(); m.frequency.value = f * 3.5; m.start(t); m.stop(t + dur + 0.5);
        this.A.track(m, m, null, 0); this.R.hold(m, t);
        const mg = ctx.createGain(); mg.gain.setValueAtTime(f * 1.6, t); mg.gain.setTargetAtTime(0, t, 0.18);
        m.connect(mg).connect(c.frequency);
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.002); g.gain.setTargetAtTime(0, t + 0.002, Math.max(0.15, dur * 0.35));
        c.connect(g).connect(dest);
    }
    // bass: 'sub' (a clean sine), 'saw' (filtered), 'finger' (a plucked electric bass), 'walk'
    bassNote(t, n, dur, v, kind, dest) {
        if (kind === 'sub') {
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.setTargetAtTime(v * 0.8, t + 0.01, 0.2); g.gain.setTargetAtTime(0, t + dur, 0.035);
            this.o('sine', n, t, dur + 0.3).connect(g); this.o('triangle', n + 12, t, dur + 0.3).connect(this.R.env(t, v * 0.14, 0.005, 0.07)).connect(dest);
            g.connect(dest);
        } else {
            const f = this.chain(t, dur, { v, dest, cut0: kind === 'saw' ? 2400 : 900, cut1: kind === 'saw' ? 320 : 380, fdec: 0.08, q: kind === 'saw' ? 3 : 1.5, atk: 0.004, sus: 0.55, dec: 0.12, rel: 0.04 });
            this.o('sawtooth', n, t, dur + 0.3).connect(f);
            this.o('square', n - 12, t, dur + 0.3).connect(f);
        }
    }
    // the voice: a saw through three formant filters. o: { fs: formant scale (a higher voice), atk, rel, sus, vib (cents), from (a ratio to scoop up from), to (a ratio to fall to), v2: a second vowel }
    sing(t, n, dur, vowel, v, dest, o = {}) {
        const ctx = this.ctx, R = this.R, F = FORM[vowel] || FORM.a, fs = o.fs || 1;
        const src = ctx.createOscillator(); src.type = 'sawtooth';
        const f0 = hz(n);
        if (o.from) { src.frequency.setValueAtTime(f0 * o.from, t); src.frequency.setTargetAtTime(f0, t, o.glide || 0.035); } else src.frequency.setValueAtTime(f0, t);
        if (o.to) src.frequency.setTargetAtTime(f0 * o.to, t + Math.min(dur * 0.4, 0.12), 0.07);
        const env = ctx.createGain(), atk = o.atk || 0.012, rel = o.rel || 0.045;
        env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(v, t + atk);
        if (o.sus !== undefined) env.gain.setTargetAtTime(v * o.sus, t + atk, o.dec || 0.08);
        env.gain.setTargetAtTime(0, t + dur, rel);
        const end = t + dur + rel * 6 + 0.05;
        const pre = ctx.createGain(); pre.gain.value = 0.55 * VOXK; src.connect(pre);
        const F2 = o.v2 ? FORM[o.v2] : null;
        for (let k = 0; k < 3; k++) {
            const bp = R.filter('bandpass', F[k] * fs, [5, 7, 9][k]);
            if (F2) bp.frequency.setTargetAtTime(F2[k] * fs, t + dur * 0.45, dur * 0.22);
            const gn = ctx.createGain(); gn.gain.value = [1, 0.6, 0.32][k];
            pre.connect(bp); bp.connect(gn).connect(env);
        }
        env.connect(dest);
        if (o.vib && dur > 0.28) {
            const l = ctx.createOscillator(); l.frequency.value = 5.3;
            const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.setTargetAtTime(o.vib, t + 0.16, 0.14);
            l.connect(lg).connect(src.detune); l.start(t); l.stop(end); this.A.track(l, l, null, 0); this.R.hold(l, t);
        }
        src.start(t); src.stop(end); this.A.track(src, src, null, 0); this.R.hold(src, t);
        // the consonant: a breath of noise before the vowel
        if (o.hard) this.breath(t - 0.006, 0.02, v * 0.5, dest, 3500 + 2500 * hashf(n + t));
    }
    breath(t, dur, v, dest, fc) {
        const R = this.R, s = R.noise(t, dur);
        s.connect(R.filter('bandpass', fc, 1.2)).connect(R.env(t, v, 0.002, dur * 0.4)).connect(dest);
    }
    // a chord sung: one voice a note
    choir(t, notes, dur, vowel, v, o = {}) { for (const n of notes) this.sing(t, n, dur, vowel, v, this.vox, { atk: 0.08, rel: 0.2, vib: 14, fs: 1.12, sus: 0.85, ...o }); }
    // a shout: "hey!", "yeah", "uh"
    shout(t, n, v, kind = 'hey', fs = 1) {
        if (kind === 'uh') this.sing(t, n - 5, 0.14, 'o', v, this.vox, { from: 1.2, to: 0.85, fs, hard: true, rel: 0.06 });
        else this.sing(t, n, kind === 'yeah' ? 0.26 : 0.18, kind === 'yeah' ? 'e' : 'ae', v, this.vox, { from: 1.15, to: 0.78, fs, hard: true, rel: 0.06, v2: kind === 'yeah' ? 'a' : undefined });
    }
    // a syllable of the flow
    syl(t, y, spb, v, fs = 1) {
        const dur = Math.max(0.06, y.l * spb * 0.82);
        this.sing(t, y.p, dur, y.vowel, v * (y.acc ? 1.15 : 0.9), this.vox, { fs, hard: y.hard, from: y.acc ? 1.04 : 0, atk: 0.008, rel: 0.035, sus: 0.7, dec: 0.06 });
    }

    // ------------------------------------------------------------ one sixteenth note
    // Called by the radio for every step of a station of the new kind.
    step(st, step, t0, spb) {
        const P = this.pos(st, step), now = this.A.now(), i = P.i;
        let t = Math.max(now + 0.002, t0 + (hashf(step * 0.37 + st.seed) - 0.5) * 0.0035);
        if (i & 1) t += st.swing * spb;
        const v = 0.9 + 0.2 * hashf(step * 1.7 + st.seed * 0.1);
        GEN[st.genre].call(this, st, P.S, P.B, i, t, spb, v, step);
    }

    // The station's own sting: a sparkle (pop) or a scratch, a hit and a hey (rap), and a sung chord
    ident(st, t) {
        const R = this.R, ctx = this.ctx, root = 60 + st.root, I = st.ident, fem = !!st.female;
        const pop = st.genre === 'pop' || st.genre === 'indie' || st.genre === 'synth';
        // (the chord bus is still the song's: this is its own, short and dry)
        const dest = this.fx;
        if (pop) {
            I.notes.forEach((iv, k) => this.pluck(t + 0.1 + k * 0.085, root + 12 + iv, 0.25, 0.1, dest, { cut0: 5200 }));
            this.hit('riser', t, 0.18, dest, 3.2, 0);
            this.choir(t + 0.5, [root, root + 4, root + 7].map((n) => n + (st.mode === 'minor' ? -1 : 0)), 1.0, I.vowel, 0.09, { fs: 1.15 });
            this.hit('crash', t + 0.5, 0.2, dest);
        } else {
            const s = R.noise(t, 0.3);
            const f = R.filter('bandpass', 900, 3); f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(3500, t + 0.09); f.frequency.linearRampToValueAtTime(600, t + 0.2);
            s.connect(f).connect(R.env(t, 0.22, 0.01, 0.12, 0.12)).connect(dest);
            const h = this.hit('sub808', t + 0.3, 0.6, dest, hz(root - 24) / BASE808);
            if (h) h.s.stop(t + 1.2);
            this.hit('snareBoom', t + 0.3, 0.4, dest);
            this.shout(t + 0.4, root - 12, 0.3, 'hey', fem ? 1.12 : 1);
            [0, 7, 12].forEach((iv, k) => this.bell(t + 0.55 + k * 0.12, root + 12 + iv, 0.6, 0.07, dest));
        }
    }
}

// ================================================================ the arrangers
// Each gets (station, song, bar, step in the bar, time, a sixteenth's length, velocity, step).
// Kicks and snares come as strings of sixteenths: x a hit, X an accent, o soft, g a ghost note.
const hasTok = (pat, i) => pv(pat[i]);

function gPop(st, S, B, i, t, spb, v, step) {
    const k = B.kind, sec = B.sec, first = B.b === 0, bar16 = spb * 16;
    const chorus = k === 'chorus', verse = k === 'verse', pre = k === 'pre', intro = k === 'intro', bridge = k === 'bridge', outro = k === 'outro';
    const lastPre = pre && B.last, gapBeat = lastPre && i >= 12;
    const H = hashf(B.idx * 3.1 + S.n * 7.7);
    const drums = !gapBeat && (chorus || verse || pre || (intro && B.b >= 2) || (outro && B.b === 0) || (bridge && B.last));
    const lvl = chorus ? 1 : pre ? 0.85 : verse ? 0.8 : 0.7;
    // the kick, four on the floor; the chords and the bass pump with it
    if (drums && i % 4 === 0) { this.hit('kickPop', t, 0.95 * v * lvl, this.drum); this.duck(t, chorus ? 0.22 : 0.4, 0.17); }
    if (chorus && i === 14 && B.b % 4 === 3) this.hit('kickPop', t, 0.5 * v, this.drum);
    // clap on two and four, a snare under it in the chorus
    if (drums && (i === 4 || i === 12) && !(intro && B.b < 3)) {
        this.hit('clap', t, (chorus ? 0.55 : 0.4) * v, this.drum);
        if (chorus) this.hit('snarePop', t, 0.28 * v, this.drum);
    }
    // hats: off-beat open hat, soft closed sixteenths in the chorus, a shaker
    if (!gapBeat && !outro && !intro) {
        if (i % 4 === 2) this.hit('hatOpen', t, (chorus ? 0.22 : 0.15) * v, this.drum);
        if (chorus && i % 2 === 1) this.hit('hatClosed', t, 0.13 * v, this.drum);
        else if (i % 4 === 0 && !chorus) this.hit('hatClosed', t, 0.1 * v, this.drum);
        if ((chorus || pre) && i % 2 === 0) this.hit('shaker', t, 0.1 * v, this.drum, 1.1);
    }
    // the build: the last two bars of a pre-chorus
    if (pre && B.b === B.nb - 2 && i === 0) {
        this.hit('riser', t, 0.3, this.fx, 4 / (2 * bar16));
        this.hp.frequency.setValueAtTime(30, t); this.hp.frequency.exponentialRampToValueAtTime(1800, t + 2 * bar16 - 0.02);
    }
    if (lastPre) {
        // a snare roll that quickens, then a breath: only the riser for the last beat
        const rate = i < 4 ? 4 : i < 8 ? 2 : i < 12 ? 1 : 0;
        if (rate && i % rate === 0) this.hit('snarePop', t, (0.25 + 0.05 * i) * v, this.drum, 1 + i * 0.012);
    }
    if (chorus && first && i === 0) {
        this.hp.frequency.cancelScheduledValues(t - 0.001); this.hp.frequency.setValueAtTime(20, t - 0.001);
        this.hit('impact', t, 0.7, this.fx); this.hit('crash', t, 0.3, this.fx); this.duck(t, 0.15, 0.3);
    }
    if ((verse || bridge || intro) && first && i === 0 && sec > 0) this.hit('crash', t, 0.12, this.fx);
    // the bass: off-beat eighths on the root, the octave bouncing; sub only in the verse
    if (!gapBeat && (verse || chorus || pre || (intro && B.b >= 2)) && i % 4 === 2) {
        const oct = chorus && (i === 6 || i === 14) ? 12 : 0;
        const nt = (pre && B.b >= 2) || (i === 14 && B.last) ? B.nbass : B.bass;
        this.bassNote(t, nt + oct, spb * 3, (chorus ? 0.3 : 0.26) * v, chorus ? 'saw' : 'sub', this.bass);
    }
    // chords: plucked stabs in the 3-3-2 rhythm; a pad (a supersaw in the chorus) held through the bar
    const stab = chorus ? 'x..x..x...x.x...' : verse ? 'x.....x.......x.' : intro ? '' : pre ? 'x..x..x.x..x..x.' : '';
    if (stab && !gapBeat && stab[i] !== '.') this.synthChord(t, B.vo, spb * (chorus ? 1.5 : 1.2), { v: (chorus ? 0.05 : 0.045) * v, dest: this.chordIn, cut0: 4200, cut1: 900, fdec: 0.05, q: 1.5, atk: 0.003, sus: 0.2, dec: 0.06, rel: 0.04, det: [-9, 9] });
    if (i === 0 && !(pre && lastPre)) {
        const len = bar16 * (verse || outro ? 2 : 1) - 0.05;
        if (verse && B.b % 2 === 1) { /* held from the last bar */ } else {
            this.synthChord(t, B.vo.map((n) => n - (chorus ? 0 : 12)).slice(0, 4), len, { v: chorus ? 0.04 : intro || bridge ? 0.05 : 0.035, dest: this.chordIn, cut0: chorus ? 2400 : 900, cut1: chorus ? 5200 : 1700, fdec: 0.6, q: 0.8, atk: chorus ? 0.02 : 0.35, rel: 0.3, det: chorus ? [-14, -5, 5, 14] : [-9, 9] });
        }
    }
    // the tune: soft pluck in the verse, a bright lead in the chorus, held notes in the build
    if (!gapBeat && (verse || chorus || pre || bridge)) for (const [s, n, l] of B.mel) if (s === i && !(bridge && B.b < B.nb - 1)) {
        const hi = chorus ? n + 0 : n;
        if (chorus) this.synthChord(t, [hi], l * spb * 0.95, { v: 0.06 * v, dest: this.lead, cut0: 5200, cut1: 3200, fdec: 0.2, q: 1, atk: 0.006, sus: 0.7, dec: 0.2, rel: 0.05, det: [-12, 0, 12] });
        else this.pluck(t, hi, l * spb * 0.9, (verse ? 0.06 : 0.07) * v, this.lead);
    }
    // voices: ooh and ah behind the chorus, chopped "ah" on the off-beats, a "hey" at the turn
    if (chorus) {
        if (i === 0 || i === 8) this.choir(t, B.vo.slice(1, 4), spb * 7.5, i === 0 ? 'a' : 'o', 0.05 * v, { fs: 1.15 });
        // vocal chops: a high voice (formants raised as a woman's are) cut into sixteenths that follow the tune,
        // each a quick scoop up to its note; a stutter of the same syllable on the bar's last beat
        const CH = 'x..x..x.x.x..x..', vow = ['a', 'i', 'e', 'a', 'o'];
        if (CH[i] !== '.' && H > 0.15) {
            let nt = B.vo[(i + B.b) % B.vo.length] + 12;
            for (const [s0, n] of B.mel) if (s0 <= i) nt = n + 12;
            while (nt > 86) nt -= 12;
            this.sing(t, nt, spb * (i === 6 || i === 13 ? 1.8 : 1.1), vow[(i + B.b) % vow.length], 0.065 * v, this.vox, { from: 0.93, glide: 0.02, hard: i % 4 === 0, fs: 1.28, rel: 0.025, atk: 0.006, vib: i === 6 ? 20 : 0 });
        }
        if (B.b % 4 === 3 && i >= 12) this.sing(t, B.vo[2] + 24 > 88 ? B.vo[2] + 12 : B.vo[2] + 24, spb * 0.55, 'a', (0.03 + 0.012 * (i - 12)) * v, this.vox, { fs: 1.3, rel: 0.015, atk: 0.003, hard: true });
        if (B.last && i === 14) this.shout(t, B.vo[2] + 12, 0.07, 'hey', 1.15);
    } else if (verse && i === 14 && B.b % 2 === 1) this.sing(t, B.vo[2] + 12, spb * 2, 'o', 0.05 * v, this.vox, { from: 0.94, fs: 1.28, vib: 14, atk: 0.02 });
    else if (verse && B.b % 4 === 1 && (i === 10 || i === 11)) this.sing(t, B.vo[1] + 12 + (i === 11 ? 2 : 0), spb * 0.9, 'i', 0.04 * v, this.vox, { from: 0.95, fs: 1.28, rel: 0.02, hard: true });
    else if (bridge && i === 0) this.choir(t, B.vo.slice(0, 3).map((n) => n + 12), bar16 * 0.95, 'a', 0.05 * v, { fs: 1.15 });
}

function gIndie(st, S, B, i, t, spb, v, step) {
    const k = B.kind, first = B.b === 0, bar16 = spb * 16;
    const chorus = k === 'chorus', verse = k === 'verse', pre = k === 'pre', intro = k === 'intro', bridge = k === 'bridge', outro = k === 'outro';
    const drums = chorus || verse || pre || (intro && B.b >= 2) || (bridge && B.b >= 2);
    const lvl = chorus ? 1 : pre ? 0.9 : 0.78;
    // a soft drum machine: kick, rim on two and four, eighth hats, a tambourine (the shaker) in the chorus
    if (drums) {
        const kp = chorus ? 'x.....x.x.x.....' : verse ? 'x.......x.x.....' : 'x.....x.........';
        if (kp[i] !== '.') { this.hit('kickSoft', t, 0.85 * v * lvl, this.drum); this.duck(t, 0.6, 0.12, false); }
        if (i === 4 || i === 12) { this.hit(chorus ? 'snarePop' : 'rim', t, (chorus ? 1 : 1.8) * v, this.drum, chorus ? 0.95 : 1); this.hit('snarePop', t, (chorus ? 0.45 : 0.7) * v, this.drum, 1.1); }
        if (i === 4 || i === 12) if (chorus) this.hit('clap', t, 0.4 * v, this.drum);
        if (i % 2 === 0) this.hit('hatSoft', t, (i % 4 === 2 ? 0.16 : 0.1) * v * lvl, this.drum);
        if (chorus && i % 2 === 1) this.hit('shaker', t, 0.08 * v, this.drum);
    }
    if (pre && B.last && i >= 12) this.hit('rim', t, 0.25 + 0.1 * (i - 12), this.drum, 1 + (i - 12) * 0.05);
    if (chorus && first && i === 0) this.hit('crash', t, 0.14, this.fx);
    // warm chords: a Rhodes-like piano fingerpicked in eighths in the verse, strummed in the chorus
    const order = [0, 2, 1, 3, 2, 1, 3, 2];
    if (!bridge || B.b >= 0) {
        if (verse || intro || bridge) {
            if (i % 2 === 0) { const nt = B.vo[order[i / 2] % B.vo.length]; this.rhodes(t, nt, spb * 3.2, (i === 0 ? 0.08 : 0.07) * v, this.chordIn); }
        } else if (i === 0 || i === 6 || i === 8 || i === 14) {
            B.vo.forEach((n, j) => this.rhodes(t + j * 0.012, n, spb * (i === 0 ? 5.5 : 2.4), (i === 0 ? 0.075 : 0.06) * v, this.chordIn));
        }
    }
    if (i === 0 && (chorus || pre || outro)) this.synthChord(t, B.vo, bar16 - 0.05, { v: chorus ? 0.035 : 0.025, dest: this.chordIn, cut0: 700, cut1: 1800, fdec: 0.5, atk: 0.3, rel: 0.3, det: [-8, 8], wave: 'triangle' });
    // a round bass on the kick's beats
    if (drums || intro) {
        const bp = verse ? 'x.....x...x.....' : 'x..x..x.x.x.....';
        if (bp[i] !== '.') this.bassNote(t, (i === 6 || i === 14) && !B.last ? B.fifth : B.bass + (i === 3 ? 12 : 0), spb * (i === 0 ? 4 : 2.5), 0.3 * v, 'sub', this.bass);
    }
    // the tune: a hummed voice ("ooh"), doubled by a glock in the chorus
    if (verse || chorus || pre || bridge) for (const [s, n, l] of B.mel) if (s === i && !(bridge && B.b < 2)) {
        this.sing(t, n, Math.max(0.12, l * spb * 0.92), l > 3 ? 'o' : 'u', (chorus ? 0.1 : 0.085) * v, this.vox, { fs: 1.14, vib: 16, atk: 0.03, rel: 0.08, sus: 0.85, from: l > 3 ? 0.97 : 0 });
        if (chorus) this.bell(t, n + 12, 0.5, 0.045 * v, this.lead);
    }
    if (chorus && (i === 0 || i === 8) && B.b % 2 === 0) this.choir(t, [B.vo[1] + 12, B.vo[2] + 12], spb * 7, 'u', 0.04 * v, { fs: 1.14 });
    if (intro && i === 0 && B.b % 2 === 0) this.bell(t, B.vo[2] + 12, 1, 0.05, this.lead);
}

function gSynth(st, S, B, i, t, spb, v, step) {
    const k = B.kind, first = B.b === 0, bar16 = spb * 16;
    const chorus = k === 'chorus', verse = k === 'verse', pre = k === 'pre', intro = k === 'intro', bridge = k === 'bridge', outro = k === 'outro';
    const lastPre = pre && B.last, drums = (chorus || verse || pre || (intro && B.b >= 2) || (bridge && B.last));
    const lvl = chorus ? 1 : 0.85;
    // kick on one and three (and a push), a gated snare on two and four, hats in eighths, toms as a fill
    if (drums) {
        const kp = chorus ? 'x.....x.x.x.....' : 'x.......x.....x.';
        if (kp[i] !== '.' && !(lastPre && i >= 8)) { this.hit('kickPop', t, 0.9 * v * lvl, this.drum, 0.96); this.duck(t, 0.5, 0.14); }
        if ((i === 4 || i === 12) && !(intro && B.b < 3)) this.hit('snareGate', t, 0.5 * v * lvl, this.drum);
        if (i % 2 === 0) this.hit(i % 4 === 2 ? 'hatOpen' : 'hatClosed', t, (i % 4 === 2 ? 0.14 : 0.1) * v, this.drum);
        if (chorus && i % 2 === 1) this.hit('hatClosed', t, 0.06 * v, this.drum);
        if ((B.last && B.b % 4 === 3 || lastPre) && i >= 12) this.hit('tom', t, 0.5 * v, this.drum, 1.45 - 0.14 * (i - 12));
    }
    if (chorus && first && i === 0) { this.hit('crash', t, 0.22, this.fx); this.hit('impact', t, 0.4, this.fx); }
    if (pre && B.b === B.nb - 2 && i === 0) this.hit('riser', t, 0.2, this.fx, 4 / (2 * bar16));
    // a sixteenth-note bass: the root with the octave, then a fifth at the end of the bar
    if (verse || chorus || pre || (intro && B.b >= 1) || bridge) {
        const pat = chorus ? [0, 12, 0, 12, 0, 12, 0, 7] : [0, 0, 12, 0];
        const nt = B.bass + 12 + pat[i % pat.length] - (i % 2 ? 0 : 0);
        if (i % 2 === 0 || chorus) this.bassNote(t, nt - 12 + (i === 15 ? 0 : 0), spb * 1.3, (chorus ? 0.2 : 0.17) * v, 'saw', this.bass);
    }
    // the arpeggio: sixteenths up the chord and back, in the echo; it opens with the intro
    if (intro || verse || chorus || pre || bridge) {
        const seq = [0, 1, 2, 3, 2, 1], nt = B.vo[seq[step % 6] % B.vo.length] + (seq[step % 6] >= 3 ? 12 : 0) + 12;
        if (!(bridge && B.b < 2)) this.pluck(t, nt, spb * 0.9, (chorus ? 0.04 : 0.05) * v * (intro ? 1.1 : 1) * (i % 4 === 0 ? 1.25 : 0.85), this.lead, { cut0: intro ? 1800 + 700 * B.b : 4200, cut1: 600 });
    }
    // a wide pad, strings
    if (i === 0) this.synthChord(t, B.vo.slice(0, 4), bar16 - 0.05, { v: chorus ? 0.04 : 0.032, dest: this.chordIn, cut0: 1200, cut1: chorus ? 3800 : 1900, fdec: 0.7, q: 0.7, atk: 0.25, rel: 0.25, det: [-10, 0, 10] });
    // the tune: a detuned square lead with a little slide, in the verse a softer one
    if (verse || chorus || bridge) for (const [s, n, l] of B.mel) if (s === i && !(bridge && B.b < 2)) {
        const d = Math.max(0.1, l * spb * 0.93), dest = this.lead;
        const f = this.chain(t, d, { v: (chorus ? 0.07 : 0.05) * v, dest, cut0: 4800, cut1: chorus ? 2600 : 1700, fdec: 0.12, q: 1.2, atk: 0.008, sus: 0.8, dec: 0.15, rel: 0.05 });
        const a = this.o('square', n, t, d + 0.3, -7), b = this.o('sawtooth', n, t, d + 0.3, 8);
        a.connect(f); b.connect(f);
        if (l > 2) { a.frequency.setValueAtTime(hz(n - 2), t); a.frequency.setTargetAtTime(hz(n), t, 0.03); }
    }
    // a vocoder-like "ah" choir, flat and robotic, on the chorus
    if (chorus && (i === 0 || i === 8)) this.choir(t, B.vo.slice(1, 4), spb * 7.4, 'a', 0.04 * v, { vib: 0, fs: 1.1, atk: 0.03 });
    if (chorus && B.last && i === 14) this.shout(t, B.vo[2] + 12, 0.07, 'hey', 1.15);
}

// the trap, boom-bap and cloud arrangers share the voice of the flow and the sub
function gBoom(st, S, B, i, t, spb, v, step) {
    const k = B.kind, first = B.b === 0, bar16 = spb * 16, b4 = B.b % 4;
    const verse = k === 'verse', hook = k === 'hook', intro = k === 'intro', bridge = k === 'bridge', outro = k === 'outro';
    const H = hashf(B.idx * 1.3 + S.n * 5.1);
    const drums = verse || hook || (bridge && B.b >= 2) || (outro && B.b === 0) || (intro && B.b >= 1);
    // dusty drums: the kick on one and a pushed one (varying from bar to bar), the snare on two and four, swung hats
    const kicks = ['x.....x...x.....', 'x.......x.x.....', 'x..g..x..x.x....', 'x.....g.x..x....'];
    const kp = kicks[(hook ? 1 : (B.b + S.n) % 4 === 2 ? 2 : 0) + (b4 === 3 ? 1 : 0)] || kicks[0];
    if (drums) {
        const kv = pv(kp[i]);
        if (kv) this.hit('kickBoom', t, 0.95 * kv * v, this.drum, 1 + (i % 3) * 0.01);
        if ((i === 4 || i === 12)) this.hit('snareBoom', t, (hook ? 0.6 : 0.55) * v, this.drum);
        if (b4 === 3 && B.last && i >= 12 && i !== 12) this.hit('snareBoom', t, 0.2 + 0.1 * (i - 12), this.drum, 1 + 0.02 * (i - 12));
        if (i === 7 && H < 0.4) this.hit('snareBoom', t, 0.15, this.drum, 0.96);
        if (i % 2 === 0) this.hit('hatClosed', t, (i % 4 === 0 ? 0.13 : 0.1) * v, this.drum, 0.96);
        else if (H < 0.6 || hook) this.hit('hatSoft', t, 0.07 * v, this.drum);
        if (i === 14 && (b4 % 2 === 1 || hook)) this.hit('hatOpen', t, 0.1 * v, this.drum);
    }
    if (first && i === 0 && (hook || bridge) && B.sec > 0) this.hit('crash', t, 0.1, this.fx);
    // Rhodes-like stabs from a record: held on the one, a stab on the swung "and" of two, another in the bar's second half
    const stabP = hook ? 'x.....x.....x.x.' : verse ? (b4 % 2 ? 'x.......x.....x.' : 'x.....x.........') : 'x...............';
    if ((drums || intro || bridge || outro) && stabP[i] !== '.') {
        const long = i === 0 ? spb * (hook ? 5 : 6) : spb * 2;
        B.vo.forEach((n, j) => this.rhodes(t + 0.007 * j, n, long, (i === 0 ? 0.08 : 0.065) * v * (1 - 0.1 * j), this.chordIn));
    }
    // a warm bass walking between the chord's notes on the kicks
    if (drums || intro) {
        const bp = hook ? 'x.....x...x...x.' : 'x.....x...x.....';
        if (bp[i] !== '.') {
            const nt = i === 0 ? B.bass : i === 6 ? B.fifth - (B.fifth > B.bass + 7 ? 12 : 0) : i === 10 ? B.bass + 12 : (B.last ? B.nbass + (H < 0.5 ? -1 : 1) : B.fifth);
            this.bassNote(t, nt, spb * (i === 0 ? 5 : 3), 0.3 * v, 'finger', this.bass);
        }
    }
    // the flow (in verses), and in the hook the same rhythm chopped and shouted
    if (B.flow) {
        for (const y of B.flow) if (Math.floor(y.s) === i) {
            const ty = t + (y.s - i) * spb;
            if (verse) this.syl(ty, y, spb, 0.1 * v);
            else if (y.s % 4 === 0 || y.s === 6 || y.s === 14) this.sing(ty, y.p + 7 + (B.d === 'V' ? 0 : 0), Math.min(spb * 2.4, spb * y.l * 1.6), 'a', 0.08 * v, this.vox, { from: 0.92, hard: true, rel: 0.04, atk: 0.006, fs: 1 });
        }
        if (verse && B.b % 2 === 1 && i === 14 && H < 0.5) this.shout(t, 47, 0.07, H < 0.25 ? 'yeah' : 'uh');
    }
    if (hook && (i === 0 || i === 8)) this.choir(t, [B.vo[1], B.vo[2]], spb * 7, i === 0 ? 'o' : 'u', 0.05 * v, { fs: 1 });
    // a tune on a vibes-like bell in the hook, echoing the vocal
    if (hook || (intro && B.b >= 1)) for (const [s, n, l] of B.mel) if (s === i) this.bell(t, n + 12, 0.6, 0.05 * v, this.lead);
}

function gTrap(st, S, B, i, t, spb, v, step) {
    const k = B.kind, first = B.b === 0, bar16 = spb * 16, b4 = B.b % 4;
    const verse = k === 'verse', hook = k === 'hook', intro = k === 'intro', bridge = k === 'bridge', outro = k === 'outro';
    const H = hashf(B.idx * 1.9 + S.n * 3.7), HB = hashf(B.idx * 0.77 + 11);
    const drums = verse || hook || (outro && B.b === 0) || (intro && B.b >= 2);
    const lastOfEight = B.b % 8 === 7 || B.last;
    const preHook = (verse || bridge) && B.last && st.cache[S.n].bars[B.idx + 1] && ['hook'].includes(st.cache[S.n].bars[B.idx + 1].kind);
    // half-time: the snare on the third beat; kicks syncopated, in the 808's company
    const kicks = ['x..x..x...x.....', 'x.....x..x.x....', 'x..x......x..x..', 'x.x...x..g.x..x.'];
    const kp = kicks[(B.b * 2 + S.n + (hook ? 1 : 0)) % 4];
    // the 808 plays the bass line on the kicks (and a few more), sliding into the next note
    const bassHere = drums && (kp[i] !== '.' || (hook && (i === 10 || i === 14) && H > 0.4));
    if (drums) {
        if (kp[i] !== '.') this.hit('kickTrap', t, 0.8 * v * pv(kp[i]), this.drum);
        if (i === 8) { this.hit('clapTrap', t, 0.55 * v, this.drum); this.hit('snarePop', t, 0.28 * v, this.drum, 0.9); }
        if (i === 8 && hook && B.b % 2 === 1) this.hit('clapTrap', t + 0.012, 0.25 * v, this.drum, 0.97);
    }
    if (bassHere || (hook && first && i === 0)) {
        let nt = B.bass + (i === 10 ? 12 : 0);
        // the 808: glide to this note from the last one when they are close; a bounce an octave up on the last hit of the bar
        const hit = this.hit('sub808', t, 0.78 * v, this.bass, hz(nt) / BASE808);
        const prev = this.last808;
        if (prev) { prev.g.gain.setTargetAtTime(0, t - 0.004, 0.006); try { prev.s.stop(t + 0.05); } catch (e) { /* already */ } }
        if (hit) {
            this.last808 = hit;
            // a slide: starts a little below or above and glides to the note within a sixteenth
            if ((i === 10 || i === 14 || (hook && i === 3)) && H < 0.7) { hit.s.playbackRate.setValueAtTime(hz(nt) / BASE808 * 1.12, t); hit.s.playbackRate.exponentialRampToValueAtTime(hz(nt) / BASE808, t + spb * 0.8); }
            if (B.last && i === 14) { hit.s.playbackRate.setValueAtTime(hz(nt) / BASE808, t); hit.s.playbackRate.exponentialRampToValueAtTime(hz(B.nbass) / BASE808, t + spb * 1.6); }
            this.hit('click', t, 0.3 * v, this.drum);
        }
    }
    // hats: eighths, a sixteenth now and then, rolls and triplet bursts that quicken at the ends of the phrases
    const hatOn = drums || (intro && B.b >= 2);
    if (hatOn) {
        const roll = b4 === 3 && i >= 12 ? 3 : b4 === 1 && i === 6 ? 2 : (HB < 0.35 && i === 14) ? 2 : (HB > 0.8 && i === 10) ? 1 : 0;
        if (roll === 0) {
            if (i % 2 === 0) this.hit('hatClosed', t, (i % 4 === 0 ? 0.16 : 0.12) * v, this.drum, 1 + 0.02 * ((i / 2) % 3));
            else if (hook && i % 4 === 1 || (H > 0.7 && i % 4 === 3)) this.hit('hatClosed', t, 0.07 * v, this.drum, 1.05);
            if (i === 6 && H > 0.5) this.hit('hatOpen', t, 0.1 * v, this.drum);
        } else if (roll === 1) {
            // a triplet burst across two steps
            for (let j = 0; j < 3; j++) this.hit('hatClosed', t + j * spb * 2 / 3, (0.09 + 0.03 * j) * v, this.drum, 1 + 0.03 * j);
        } else if (roll === 2) {
            for (let j = 0; j < 4; j++) this.hit('hatClosed', t + j * spb / 2, (0.07 + 0.025 * j) * v, this.drum, 1 + 0.02 * j);
        } else {
            // a roll that climbs in pitch and level over the last beat
            for (let j = 0; j < 2; j++) this.hit('hatClosed', t + j * spb / 2, (0.06 + 0.02 * (i - 12) + 0.03 * j) * v, this.drum, 1 + 0.025 * ((i - 12) * 2 + j));
        }
    }
    // dark pads, bells playing the tune, a riser into the hook
    if (i === 0 && !(bridge && B.b % 2)) this.synthChord(t, B.vo.slice(0, 3), bar16 - 0.04, { v: verse ? 0.032 : 0.04, dest: this.chordIn, cut0: 700, cut1: hook ? 1500 : 1000, fdec: 0.9, q: 1, atk: 0.2, rel: 0.4, det: [-10, 0, 10] });
    if (hook || intro || bridge || (verse && b4 % 2 === 0)) for (const [s, n, l] of B.mel) if (s === i) this.bell(t, n + (hook ? 12 : 0), 0.7, (hook ? 0.06 : 0.05) * v, this.lead);
    if (preHook && i === 0) { this.hit('riser', t, 0.25, this.fx, 4 / bar16); }
    if (preHook && i >= 12) this.hit('snarePop', t, 0.15 + 0.07 * (i - 12), this.drum, 1 + 0.03 * (i - 12));
    if (hook && first && i === 0) { this.hit('impact', t, 0.55, this.fx); this.hit('crash', t, 0.16, this.fx); }
    // the flow, chopped vocals and ad-libs
    if (B.flow) for (const y of B.flow) if (Math.floor(y.s) === i) {
        const ty = t + (y.s - i) * spb;
        if (verse) this.syl(ty, y, spb, 0.1 * v);
        else if (y.acc) this.sing(ty, y.p + 12 + (y.s === 8 ? 3 : 0), spb * 1.8, 'ae', 0.07 * v, this.vox, { from: 0.9, hard: true, rel: 0.035, atk: 0.005 });
    }
    if (drums && !hook && B.b % 2 === 1 && i === 12 && H < 0.6) this.shout(t, 49, 0.09, H < 0.3 ? 'yeah' : 'uh');
    if (hook && (i === 14) && B.b % 2 === 1) this.shout(t, 52, 0.1, 'hey');
}

function gCloud(st, S, B, i, t, spb, v, step) {
    const k = B.kind, first = B.b === 0, bar16 = spb * 16, b4 = B.b % 4;
    const verse = k === 'verse', hook = k === 'hook', intro = k === 'intro', bridge = k === 'bridge', outro = k === 'outro';
    const H = hashf(B.idx * 2.3 + S.n * 4.1);
    const drums = verse || hook || (intro && B.b >= 1) || (bridge && B.b >= 1) || (outro && B.b === 0);
    // slow drums: a soft kick, the snare on two and four with a rim, hats with a shuffle, a sub that sings
    if (drums) {
        const kp = hook ? 'x.....x...x.....' : 'x.......x.x.....';
        if (kp[i] !== '.') { this.hit('kickSoft', t, 0.8 * v, this.drum, 0.94); this.duck(t, 0.55, 0.14, false); }
        if (i === 4 || i === 12) { this.hit('clapTrap', t, 0.28 * v, this.drum, 0.96); this.hit('rim', t, 0.18 * v, this.drum, 0.85); }
        if (i % 2 === 0) this.hit('hatSoft', t, (i % 4 === 0 ? 0.13 : 0.09) * v, this.drum, 0.98);
        if (hook && i % 4 === 3) this.hit('hatClosed', t, 0.07 * v, this.drum);
        if (B.last && i >= 14) this.hit('hatClosed', t, 0.1 * v, this.drum, 1 + 0.04 * (i - 14));
    }
    if (hook && first && i === 0) { this.hit('crash', t, 0.12, this.fx); this.hit('impact', t, 0.3, this.fx); }
    // a soft 808
    if (drums && (i === 0 || (i === 10 && H > 0.3) || (hook && i === 6))) {
        const nt = i === 0 ? B.bass : (B.last ? B.nbass : B.bass + (hook ? 7 : 0));
        const hit = this.hit('sub808', t, 0.62 * v, this.bass, hz(nt) / BASE808);
        const prev = this.last808;
        if (prev) { prev.g.gain.setTargetAtTime(0, t - 0.004, 0.006); try { prev.s.stop(t + 0.05); } catch (e) { /* already */ } }
        if (hit) { this.last808 = hit; hit.s.playbackRate.setValueAtTime(hz(nt) / BASE808 * 0.94, t); hit.s.playbackRate.exponentialRampToValueAtTime(hz(nt) / BASE808, t + 0.06); }
    }
    // wide, slow chords: a detuned pad and a soft Rhodes
    if (i === 0) {
        this.synthChord(t, B.vo.slice(0, 4), bar16 - 0.05, { v: hook ? 0.042 : 0.035, dest: this.chordIn, cut0: 900, cut1: hook ? 2800 : 1900, fdec: 0.9, q: 0.8, atk: 0.35, rel: 0.5, det: [-12, -4, 4, 12] });
        B.vo.forEach((n, j) => this.rhodes(t + 0.02 * j, n, bar16 * 0.7, 0.05 * v, this.chordIn));
    }
    if (i === 8 && (hook || H > 0.5)) B.vo.slice(1).forEach((n, j) => this.rhodes(t + 0.015 * j, n, spb * 5, 0.04 * v, this.chordIn));
    // sung flow in the verse (it follows the scale), a sung hook with long notes and a sweep up to them
    if (verse && B.flow) for (const y of B.flow) if (Math.floor(y.s) === i) {
        const ty = t + (y.s - i) * spb;
        this.syl(ty, y, spb, 0.095 * v, 1.12);
    }
    if (hook || (intro && B.b >= 1) || bridge) for (const [s, n, l] of B.mel) if (s === i && !(bridge && B.b < 1)) {
        this.sing(t, n, Math.max(0.15, l * spb * 0.95), l > 4 ? 'a' : 'o', (hook ? 0.11 : 0.08) * v, this.vox, { fs: 1.12, vib: 22, atk: 0.04, rel: 0.12, sus: 0.8, from: l > 3 ? 0.94 : 0.97, glide: 0.07 });
        if (hook && l >= 4) this.sing(t, n - 5, Math.max(0.15, l * spb * 0.95), 'u', 0.05 * v, this.vox, { fs: 1.12, vib: 18, atk: 0.06, rel: 0.12 });
    }
    if (hook && (i === 0) && b4 % 2 === 0) this.choir(t, [B.vo[1] + 12, B.vo[2] + 12], bar16 * 0.9, 'u', 0.035 * v, { fs: 1.12 });
    if (verse && i === 12 && B.b % 2 === 1 && H < 0.5) this.shout(t, 58, 0.06, 'yeah', 1.12);
    if (intro || (bridge && B.b < 1)) if (i % 8 === 0) this.bell(t, B.vo[(i / 8 + B.b) % 3 + 1] + 12, 1.2, 0.05, this.lead);
}

const GEN = { pop: gPop, indie: gIndie, synth: gSynth, boom: gBoom, trap: gTrap, cloud: gCloud, ...NEW_GEN };
