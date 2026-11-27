// Three more stations of the pop and hip-hop kind (songs.js plays them: the same song
// builder, the same Band of voices, one arranger each here). All written by the code as it
// plays: original melodies drawn by a seeded walk over the chords, made-up names and titles,
// no voice of any real artist (the voices are formant-filtered saw waves without words:
// "yeah", "hey", "ooh" and syllables), no samples, no recordings.
//
//   Voltage Riot 157    rage            157 bpm  C-sharp minor  distorted synth leads, a fuzzed 808, hard kicks, fast hats
//   Blue Smoke Radio    melodic trap    142 bpm  A minor        dark pads, sliding 808s, half-time drums, a guitar-like pluck, a sung flow
//   Sugarpop Plugg      plugg           146 bpm  F major        soft bell tunes, a bouncy 808, airy pads, snaps
//
// Each arranger is called by the Band (this = the Band) for every sixteenth note:
// (station, song, bar, step in the bar, time, a sixteenth's length, velocity, step).

const hashf = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const pv = (c) => (c === 'x' ? 1 : c === 'X' ? 1.2 : c === 'o' ? 0.6 : c === 'g' ? 0.3 : 0);
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
const BASE808 = 55;
const T = 2 / 3;

// the tunes' rhythms ([step, length] a bar) and the flows' syllables
const RH_RAGE = [[[0, 2], [2, 2], [4, 1], [6, 2], [8, 2], [10, 1], [12, 2], [14, 2]], [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]], [[0, 2], [3, 1], [4, 2], [7, 1], [8, 2], [11, 1], [12, 4]]];
const RH_MELO = [[[0, 4], [4, 2], [6, 2], [8, 6], [14, 2]], [[2, 2], [4, 4], [8, 4], [12, 4]], [[0, 6], [6, 2], [8, 3], [11, 3], [14, 2]], [[0, 3], [3, 3], [6, 4], [10, 6]]];
const RH_PLUGG = [[[0, 2], [3, 2], [6, 2], [8, 2], [11, 2], [14, 2]], [[0, 3], [3, 1], [4, 2], [8, 3], [11, 1], [12, 4]], [[2, 2], [4, 2], [6, 2], [10, 2], [12, 2]]];
const FLOW_RAGE = [
    [[0, 1], [1, 1], [2, 2], [4, 1], [5, 1], [6, 2], [8, 1], [9, 1], [10, 2], [12, 1], [13, 1], [14, 2]],
    [[0, 2], [2, 2], [4, 1], [5, 1], [6, 1], [7, 1], [8, 2], [10, 2], [12, 2], [14, 2]],
    [[1, 1], [2, 1], [3, 1], [4, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 3]],
];
const FLOW_MELO = [[[0, 2], [2, 2], [4, 3], [8, 2], [10, 2], [12, 4]], [[1, 1], [2, 2], [4, 2], [6, 2], [8, 4], [12, 3]], [[0, 3], [3, 1], [4, 2], [6, 2], [8, 2], [10, T * 3], [12, 4]]];
const FLOW_PLUGG = [[[0, 1], [1, 1], [2, 2], [4, 2], [6, 2], [8, 1], [9, 1], [10, 2], [12, 2]], [[0, 2], [2, 1], [3, 1], [4, 2], [8, 2], [10, 1], [11, 1], [12, 2], [14, 2]]];

export const NEW_STATIONS = [
    {
        id: 'rage', name: 'Voltage Riot 157', label: 'Rage', genre: 'rage', style: 'song', bpm: 157, swing: 0, seed: 7707, level: 1.2, mode: 'minor', root: 1, ext: 0, halfTime: true,
        keys: [0, 2, -3, 5], rhythms: RH_RAGE, melLo: 62, melHi: 82, flows: FLOW_RAGE, rapBase: 50, bassLo: 30,
        forms: [
            [['intro', 4], ['hook', 8], ['verse', 8], ['hook', 8], ['bridge', 4], ['verse', 8], ['hook', 8], ['outro', 2]],
            [['intro', 4], ['verse', 8], ['hook', 8], ['verse', 8], ['hook', 8], ['bridge', 4], ['hook', 8], ['outro', 2]],
        ],
        progs: { verse: [[0, 0, 5, 6], [0, 5, 3, 6], [0, 6, 5, 'V']], hook: [[0, 5, 6, 6], [5, 6, 0, 0], [0, 3, 5, 6]], bridge: [[5, 6, 0, 0], [3, 3, 6, 6]] },
        titles: ['Static Shock Parade', 'Redline Mosh', 'Chrome Teeth', 'Fuse Box Fever', 'Moshpit Satellite'],
        dj: ['Voltage Riot one five seven. Turn it up until the speakers complain.', 'This is Voltage Riot. Jump first, ask questions later.', 'Voltage Riot. Distortion is a feature, not a fault.', 'If the dashboard is shaking, you are on Voltage Riot.'],
        ident: { notes: [0, 7, 12, 19], vowel: 'ae' },
    },
    {
        id: 'melo', name: 'Blue Smoke Radio', label: 'Melodic trap', genre: 'melo', style: 'song', bpm: 142, swing: 0, seed: 8808, level: 1.3, mode: 'minor', root: 9, ext: 1, halfTime: true,
        keys: [0, -2, 3, 5], rhythms: RH_MELO, melLo: 60, melHi: 79, flows: FLOW_MELO, rapBase: 55, bassLo: 28,
        forms: [
            [['intro', 4], ['hook', 8], ['verse', 8], ['hook', 8], ['verse', 8], ['bridge', 4], ['hook', 8], ['outro', 4]],
            [['intro', 4], ['verse', 8], ['hook', 8], ['verse', 8], ['hook', 8], ['bridge', 4], ['hook', 4], ['outro', 4]],
        ],
        progs: { verse: [[0, 5, 3, 6], [0, 3, 6, 5], [5, 3, 0, 6]], hook: [[5, 3, 0, 6], [0, 5, 2, 6], [3, 5, 0, 0]], bridge: [[3, 6, 5, 5], [2, 5, 0, 0]] },
        titles: ['Rain on the Overpass', 'Glass Hearts at Three', 'Silver Lining Freeway', 'Fading Taillights', 'Cold Pool Glow'],
        dj: ['Blue Smoke Radio. Sad songs, loud bass, long drives.', 'You are riding with Blue Smoke. Let the night do the talking.', 'Blue Smoke Radio, for the feelings you do not say out loud.', 'Headlights on, heart open. Blue Smoke.'],
        ident: { notes: [0, 3, 7, 10, 14], vowel: 'o' },
    },
    {
        id: 'plugg', name: 'Sugarpop Plugg', label: 'Plugg', genre: 'plugg', style: 'song', bpm: 146, swing: 0.04, seed: 9909, level: 1.3, mode: 'major', root: 5, ext: 1, halfTime: true, female: true,
        keys: [0, 2, -2, 4], rhythms: RH_PLUGG, melLo: 67, melHi: 86, flows: FLOW_PLUGG, rapBase: 53, bassLo: 29,
        forms: [
            [['intro', 4], ['verse', 8], ['hook', 8], ['verse', 8], ['hook', 8], ['bridge', 4], ['hook', 8], ['outro', 4]],
            [['intro', 4], ['hook', 8], ['verse', 8], ['hook', 8], ['bridge', 4], ['verse', 4], ['hook', 8], ['outro', 4]],
        ],
        progs: { verse: [[0, 5, 3, 4], [0, 2, 3, 4], [3, 4, 0, 5]], hook: [[3, 4, 0, 5], [0, 4, 5, 3], [5, 3, 0, 4]], bridge: [[3, 4, 2, 5], [1, 4, 0, 0]] },
        titles: ['Bubblegum Pager', 'Jellybean Coupe', 'Pastel Paycheck', 'Soda Fountain Drip', 'Cloud Slippers'],
        dj: ['Sugarpop Plugg. Soft bells, big bounce.', 'You found Sugarpop. It is sweet, it is sticky, it is loud.', 'Sugarpop Plugg, cotton candy for your subwoofer.', 'Keep it bouncy. Sugarpop Plugg.'],
        ident: { notes: [0, 4, 7, 11, 14], vowel: 'u' },
    },
];

// mixer settings (as songs.js MIX)
export const NEW_MIX = {
    rage: { chord: 0.5, bass: 0.3, lead: 1.0, vox: 1.6, drum: 0.46, hallC: 0.2, hallL: 0.22, hallV: 0.3, echoL: 0.18, echoV: 0.25, chordCut: 6000, trim: 1.0, crackle: 0 },
    melo: { chord: 0.55, bass: 0.22, lead: 1.0, vox: 0.9, drum: 0.46, hallC: 0.3, hallL: 0.45, hallV: 0.45, echoL: 0.3, echoV: 0.3, chordCut: 4200, trim: 1.0, crackle: 0 },
    plugg: { chord: 0.55, bass: 0.24, lead: 1.0, vox: 0.8, drum: 0.47, hallC: 0.35, hallL: 0.35, hallV: 0.45, echoL: 0.35, echoV: 0.3, chordCut: 5200, trim: 1.0, crackle: 0 },
};

// The rage lead's fuzz: every note of the lead goes through one shaper and a cabinet-like
// band (made once, the first time a rage song plays).
function fuzz(band) {
    if (band.fuzzIn) return band.fuzzIn;
    const ctx = band.ctx, inp = ctx.createGain(), ws = ctx.createWaveShaper();
    ws.curve = band.A.distCurve(28);
    const hp = band.R.filter('highpass', 220, 0.7), lp = band.R.filter('lowpass', 4800, 0.9), pk = band.R.filter('peaking', 1400, 1);
    pk.gain.value = 4;
    const out = ctx.createGain(); out.gain.value = 0.22;
    inp.connect(ws).connect(hp).connect(pk).connect(lp).connect(out).connect(band.lead);
    return (band.fuzzIn = inp);
}
// an 808 note from a buffer, cutting the last one off (one bass at a time), with a slide
function bass808(band, name, t, nt, v, slideFrom, slideTime) {
    const r = hz(nt) / BASE808, hit = band.hit(name, t, v, band.bass, r);
    const prev = band.last808;
    if (prev) { prev.g.gain.setTargetAtTime(0, t - 0.004, 0.006); try { prev.s.stop(t + 0.05); } catch (e) { /* already */ } }
    if (hit) {
        band.last808 = hit;
        if (slideFrom) { hit.s.playbackRate.setValueAtTime(hz(slideFrom) / BASE808, t); hit.s.playbackRate.exponentialRampToValueAtTime(r, t + slideTime); }
    }
    return hit;
}
// the hats of the trap family: eighths, sixteenths in places, triplet bursts and rolls at the ends of phrases
function trapHats(band, B, i, t, spb, v, H, busy) {
    const b4 = B.b % 4, HB = hashf(B.idx * 0.77 + 5);
    const roll = b4 === 3 && i >= 12 ? 3 : b4 === 1 && i === 6 ? 2 : (HB < 0.3 && i === 14) ? 2 : (HB > 0.75 && i === 10) ? 1 : 0;
    if (roll === 0) {
        if (i % 2 === 0) band.hit('hatClosed', t, (i % 4 === 0 ? 0.15 : 0.11) * v, band.drum, 1 + 0.02 * ((i / 2) % 3));
        else if (busy || (H > 0.65 && i % 4 === 3)) band.hit('hatClosed', t, 0.07 * v, band.drum, 1.05);
    } else if (roll === 1) for (let j = 0; j < 3; j++) band.hit('hatClosed', t + j * spb * T, (0.08 + 0.03 * j) * v, band.drum, 1 + 0.03 * j);
    else if (roll === 2) for (let j = 0; j < 4; j++) band.hit('hatClosed', t + j * spb / 2, (0.07 + 0.02 * j) * v, band.drum, 1 + 0.02 * j);
    else for (let j = 0; j < 2; j++) band.hit('hatClosed', t + j * spb / 2, (0.06 + 0.02 * (i - 12) + 0.03 * j) * v, band.drum, 1 + 0.025 * ((i - 12) * 2 + j));
}

// ---------------------------------------------------------------- rage
function gRage(st, S, B, i, t, spb, v, step) {
    const k = B.kind, first = B.b === 0, bar16 = spb * 16, b4 = B.b % 4;
    const verse = k === 'verse', hook = k === 'hook', intro = k === 'intro', bridge = k === 'bridge', outro = k === 'outro';
    const H = hashf(B.idx * 2.9 + S.n * 1.7);
    const drums = verse || hook || (outro && B.b === 0);
    const next = st.cache[S.n].bars[B.idx + 1];
    const preHook = !hook && B.last && next && next.kind === 'hook';
    // hard kicks with the fuzzed 808 on them, the clap on the third beat (half time)
    const kicks = ['x..x..x...x..x..', 'x.....x..x.x....', 'x..x...x..x...x.', 'x.x...x..x..x...'];
    const kp = kicks[(B.b + S.n + (hook ? 1 : 0)) % 4];
    if (drums) {
        if (kp[i] !== '.') this.hit('kickRage', t, 0.85 * v, this.drum);
        if (i === 8) { this.hit('clapTrap', t, 0.6 * v, this.drum); this.hit('snarePop', t, 0.35 * v, this.drum, 1.05); }
        if (hook && i === 8 && B.b % 2) this.hit('clapTrap', t + 0.011, 0.25 * v, this.drum, 0.97);
        trapHats(this, B, i, t, spb, v, H, hook);
        if (hook && i === 4 && H > 0.5) this.hit('hatOpen', t, 0.09 * v, this.drum);
    }
    if ((drums && kp[i] !== '.') || (hook && first && i === 0)) {
        const nt = B.bass + ((i === 10 || i === 13) && H > 0.45 ? 12 : 0);
        const slide = (i === 10 || i === 13) && H < 0.7 ? nt + (H < 0.35 ? -5 : 7) : (B.last && i === 14 ? 0 : 0);
        bass808(this, 'rage808', t, nt, 0.62 * v, slide, spb * 0.9);
        if (B.last && i >= 13 && this.last808) { const s = this.last808.s; s.playbackRate.setValueAtTime(hz(nt) / BASE808, t); s.playbackRate.exponentialRampToValueAtTime(hz(B.nbass) / BASE808, t + spb * 2); }
    }
    // the lead: a fuzzed saw riff in sixteenths over the chord (the hook an octave up, doubled)
    const ld = fuzz(this);
    const riffP = hook ? 'x.xx.xx.x.xx.x.x' : verse ? 'x..x..x.x..x..x.' : 'x...x...x...x...';
    if (!outro && riffP[i] !== '.') {
        const tones = [B.vo[0], B.vo[2], B.vo[1], B.vo[2] + 12 - 12, B.vo[0] + 12];
        let nt = tones[(i + (B.b % 2) * 3) % tones.length] + 12;
        for (const [s, n] of B.mel) if (s === i) nt = n;
        while (nt > 84) nt -= 12;
        while (nt < 64) nt += 12;
        const d = spb * (hook ? 1.6 : 1.3), lv = (hook ? 0.11 : intro ? 0.05 + 0.02 * B.b : 0.08) * v;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv, t + 0.004); g.gain.setTargetAtTime(lv * 0.6, t + 0.004, 0.06); g.gain.setTargetAtTime(0, t + d, 0.03);
        g.connect(ld);
        this.o('sawtooth', nt, t, d + 0.25, -14).connect(g);
        this.o('sawtooth', nt, t, d + 0.25, 13).connect(g);
        if (hook) this.o('square', nt - 12, t, d + 0.25, 4).connect(g);
        // (a pitch dip into the long notes: a scoop)
        if (hook && i % 4 === 0) this.pluck(t, nt + 12, spb * 1.2, 0.025 * v, this.lead, { cut0: 6000, cut1: 1500 });
    }
    // a wide dark pad under the hook and the bridge, a riser into the hook
    if (i === 0 && (hook || bridge || intro)) this.synthChord(t, B.vo.slice(0, 3), bar16 - 0.04, { v: hook ? 0.035 : 0.04, dest: this.chordIn, cut0: 700, cut1: 2200, fdec: 0.8, q: 0.8, atk: 0.2, rel: 0.4, det: [-12, 0, 12] });
    if (preHook && i === 0) this.hit('riser', t, 0.28, this.fx, 4 / bar16);
    if (preHook && i >= 12) this.hit('snarePop', t, 0.15 + 0.07 * (i - 12), this.drum, 1 + 0.03 * (i - 12));
    if (hook && first && i === 0) { this.hit('impact', t, 0.55, this.fx); this.hit('crash', t, 0.18, this.fx); }
    // the voice: a shouted flow in the verse (wordless syllables), chanted hits in the hook, ad-libs
    if (B.flow) for (const y of B.flow) if (Math.floor(y.s) === i) {
        const ty = t + (y.s - i) * spb;
        if (verse) this.syl(ty, y, spb, 0.1 * v);
        else if (y.acc) this.sing(ty, y.p + 12, spb * 1.6, 'ae', 0.08 * v, this.vox, { from: 0.86, hard: true, rel: 0.03, atk: 0.004 });
    }
    if (drums && B.b % 2 === 1 && i === 14 && H < 0.6) this.shout(t, 52, 0.1, H < 0.3 ? 'yeah' : 'hey');
    if (hook && i === 0 && b4 === 0) this.shout(t, 55, 0.09, 'yeah');
}

// ---------------------------------------------------------------- melodic trap
function gMelo(st, S, B, i, t, spb, v, step) {
    const k = B.kind, first = B.b === 0, bar16 = spb * 16, b4 = B.b % 4;
    const verse = k === 'verse', hook = k === 'hook', intro = k === 'intro', bridge = k === 'bridge', outro = k === 'outro';
    const H = hashf(B.idx * 1.3 + S.n * 6.1);
    const drums = verse || hook || (outro && B.b === 0) || (bridge && B.b >= 2);
    const next = st.cache[S.n].bars[B.idx + 1];
    const preHook = !hook && B.last && next && next.kind === 'hook';
    // half time: the snare on three, sparse kicks that the 808 follows, steady hats
    const kicks = ['x.....x...x.....', 'x..x......x.....', 'x.....x..x......', 'x..x....x.x.....'];
    const kp = kicks[(B.b + S.n) % 4];
    if (drums) {
        if (kp[i] !== '.') this.hit('kickTrap', t, 0.8 * v, this.drum);
        if (i === 8) { this.hit('clapTrap', t, 0.5 * v, this.drum); this.hit('snarePop', t, 0.3 * v, this.drum, 0.92); }
        trapHats(this, B, i, t, spb, v * 0.9, H, false);
    }
    // the 808: long notes that slide into the next chord
    if ((drums && kp[i] !== '.') || (hook && first && i === 0)) {
        const nt = B.bass + (i === 10 && H > 0.5 ? 7 : 0);
        bass808(this, 'sub808', t, nt, 0.75 * v, i === 10 && H < 0.6 ? nt - 2 : 0, spb * 1.2);
        if (B.last && i === 10 && this.last808) { const s = this.last808.s; s.playbackRate.setValueAtTime(hz(nt) / BASE808, t + spb * 2); s.playbackRate.exponentialRampToValueAtTime(hz(B.nbass) / BASE808, t + spb * 5); }
    }
    // dark pads, held
    if (i === 0) this.synthChord(t, B.vo.slice(0, 4), bar16 - 0.05, { v: hook ? 0.04 : 0.033, dest: this.chordIn, cut0: 600, cut1: hook ? 1600 : 1100, fdec: 1.0, q: 0.9, atk: 0.4, rel: 0.6, det: [-10, -3, 4, 11] });
    // the guitar-like pluck: an arpeggio of the chord in eighths, ringing in the hall
    const arp = [0, 2, 1, 3, 2, 1, 3, 2];
    if ((intro || verse || hook || bridge) && i % 2 === 0) {
        const nt = B.vo[arp[i / 2] % B.vo.length] + 12;
        this.pluck(t, nt, spb * 2.6, (i % 8 === 0 ? 0.055 : 0.04) * v * (intro ? 1.2 : 1), this.lead, { cut0: 2600, cut1: 500, wave2: 'triangle' });
    }
    if (preHook && i === 0) this.hit('riser', t, 0.2, this.fx, 4 / bar16);
    if (hook && first && i === 0) { this.hit('impact', t, 0.4, this.fx); this.hit('crash', t, 0.12, this.fx); }
    // the voice: a sung flow in the verse that follows the scale, a long sung hook with a second voice under it
    if (verse && B.flow) for (const y of B.flow) if (Math.floor(y.s) === i) this.sing(t + (y.s - i) * spb, y.p + 5, Math.max(0.1, y.l * spb * 0.9), y.vowel, 0.085 * v, this.vox, { fs: 1.05, vib: 18, atk: 0.02, rel: 0.06, sus: 0.8, from: y.acc ? 0.95 : 0, glide: 0.05 });
    if (hook || (bridge && B.b >= 2)) for (const [s, n, l] of B.mel) if (s === i) {
        this.sing(t, n, Math.max(0.15, l * spb * 0.95), l > 4 ? 'a' : 'o', 0.1 * v, this.vox, { fs: 1.05, vib: 24, atk: 0.04, rel: 0.12, sus: 0.85, from: 0.94, glide: 0.08 });
        if (l >= 4) this.sing(t, n - 3, Math.max(0.15, l * spb * 0.95), 'u', 0.045 * v, this.vox, { fs: 1.05, vib: 18, atk: 0.06, rel: 0.12 });
    }
    if (hook && i === 0 && b4 % 2 === 0) this.choir(t, [B.vo[1] + 12, B.vo[2] + 12], bar16 * 0.9, 'o', 0.03 * v, { fs: 1.05 });
    if (verse && i === 12 && B.b % 2 === 1 && H < 0.45) this.shout(t, 57, 0.06, 'yeah');
}

// ---------------------------------------------------------------- plugg
function gPlugg(st, S, B, i, t, spb, v, step) {
    const k = B.kind, first = B.b === 0, bar16 = spb * 16, b4 = B.b % 4;
    const verse = k === 'verse', hook = k === 'hook', intro = k === 'intro', bridge = k === 'bridge', outro = k === 'outro';
    const H = hashf(B.idx * 3.7 + S.n * 2.3);
    const drums = verse || hook || (outro && B.b === 0) || (bridge && B.b >= 2);
    // soft drums: a round kick, a clap and a snap on three, light hats with triplets
    const kp = hook ? 'x..x...x..x.....' : 'x.....x...x.....';
    if (drums) {
        if (kp[i] !== '.') this.hit('kickSoft', t, 0.85 * v, this.drum, 1.04);
        if (i === 8) { this.hit('clap', t, 0.4 * v, this.drum, 1.05); this.hit('rim', t, 0.3 * v, this.drum, 1.25); }
        if (i % 2 === 0) this.hit('hatSoft', t, (i % 4 === 0 ? 0.14 : 0.1) * v, this.drum, 1.05);
        if ((b4 === 3 && i === 12) || (H > 0.7 && i === 6)) for (let j = 0; j < 3; j++) this.hit('hatSoft', t + j * spb * 2 * T, (0.08 + 0.02 * j) * v, this.drum, 1.1);
    }
    // the bouncy 808: short notes on and off the beat, jumping the octave
    const bp = hook ? 'x..x..x.x..x.x..' : 'x..x....x..x....';
    if ((drums || (intro && B.b >= 2)) && bp[i] !== '.') {
        const up = (i === 6 || i === 13) && H > 0.3 ? 12 : i === 11 ? 7 : 0;
        const nt = (B.last && i >= 11 ? B.nbass : B.bass) + up;
        const hit = bass808(this, 'sub808', t, nt, 0.7 * v, up ? nt - 12 : 0, spb * 0.5);
        if (hit) hit.g.gain.setTargetAtTime(0, t + spb * (i === 0 ? 2.6 : 1.6), 0.03);       // (short notes: the bounce)
    }
    // airy pads and the soft bells' tune, with the echo
    if (i === 0) this.synthChord(t, B.vo.slice(0, 4).map((n) => n + 12), bar16 - 0.05, { v: hook ? 0.03 : 0.026, dest: this.chordIn, cut0: 1200, cut1: 3200, fdec: 1.2, q: 0.6, atk: 0.5, rel: 0.7, det: [-8, 8], wave: 'triangle' });
    if (!outro && (verse || hook || intro || bridge)) for (const [s, n, l] of B.mel) if (s === i) {
        this.bell(t, n, Math.max(0.4, l * spb * 1.5), (hook ? 0.07 : 0.06) * v, this.lead);
        if (hook) this.bell(t + 0.004, n + 12, 0.5, 0.025 * v, this.lead);
    }
    if (intro && i % 4 === 0) this.bell(t, B.vo[(i / 4 + B.b) % B.vo.length] + 24, 0.8, 0.04, this.lead);
    if (hook && first && i === 0) this.hit('crash', t, 0.1, this.fx);
    // the voice: a light flow in the verse, a high "ooh" in the hook, ad-libs
    if (verse && B.flow) for (const y of B.flow) if (Math.floor(y.s) === i) this.syl(t + (y.s - i) * spb, y, spb, 0.085 * v, 1.08);
    if (hook && (i === 0 || i === 8)) this.choir(t, [B.vo[1] + 12, B.vo[3 % B.vo.length] + 12], spb * 7, i === 0 ? 'u' : 'o', 0.035 * v, { fs: 1.2 });
    if (hook && B.flow) for (const y of B.flow) if (Math.floor(y.s) === i && y.acc) this.sing(t + (y.s - i) * spb, y.p + 12, spb * 1.6, 'e', 0.06 * v, this.vox, { from: 0.9, hard: true, fs: 1.15, rel: 0.04 });
    if (drums && B.b % 2 === 1 && i === 14 && H < 0.5) this.shout(t, 55, 0.07, H < 0.25 ? 'yeah' : 'uh', 1.1);
}

export const NEW_GEN = { rage: gRage, melo: gMelo, plugg: gPlugg };
export const NEW_KICK = { rage: 'kickRage', melo: 'kickTrap', plugg: 'kickSoft' };
export const NEW_PV = pv;
