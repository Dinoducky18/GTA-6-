// Spoken lines: the townsfolk (greetings, bumped, shot at, a car taken), the police, the
// people who give missions and the story's characters, the radio's DJs. They speak with
// the browser's speech synthesis, and only with a voice that runs on the device
// (round 18: online voices too while the device is online; offline only the device's own).
//
// - Each character has a voice of their own: one of the device's voices picked by their
//   name, with a pitch and a rate of their own (a woman's line prefers a voice whose name
//   says so where the device names them, and a higher pitch).
// - One line at a time. Lines wait in a short queue by priority (the story first, then
//   the police and the played character, then the townsfolk); a line that has waited too
//   long for its moment is dropped, a townsperson does not repeat himself, and each kind has
//   a pause after it, so they never overlap and never chatter. A line cuts the one being
//   said only when it matters more (story over reaction over chatter), and not when that
//   one is nearly said.
// - How it is said (audio/speechtext.js): numbers, money and symbols spelt out, long lines
//   cut into pieces with a pause between, the mood (calm, angry, scared, hurt, joking, whisper,
//   shout), the speaker's age and kind changing rate, pitch and volume; a voice that stops
//   answering is cancelled and the line goes on; a paused browser is resumed.
// - Volume: the Voices volume setting times the sound volume; a line from someone far
//   off is quieter, and beyond 35 m it is not said at all.
// - Subtitles for the lines that matter (the police, and whatever asks for them; the
//   missions show their own).
// - No voice on the device (or speech switched off): the line is shown as a subtitle if
//   it matters, and a murmur of syllables at the pitch of the voice is heard from where
//   the speaker is (a buzz through vowel formants, one long-lived voice: no nodes are
//   made per line).
// - The speaking character acts: game.people.speak(ped, secs, mood) turns them to the
//   player, talks with their hands and head, and moves the mouth (game/people.js); the
//   missions do the same for their speakers (missions/missions.js say()).
// - Round 22: where the neural voices' files are beside the page (audio/neuralvoice/index.js: the desktop app's
//   Full and HD editions, a page served over http), a line is said by a small neural speech model in the speaker's
//   own voice (by key, sex, age and city), played through the game's sound graph from where the speaker is. The
//   line's pieces are asked for as soon as it is queued; if the first is not made within NV_HOLD of the line's
//   turn, or anything fails, the present voice says the line (and the neural one is kept for the next time).
//   mouthAt(who) gives the mouth's openness 0..1 while a line is said (from the sound itself for a neural line).

import { Deck } from './deck.js';
import { speakable, chunks, pauseAfter, estimate, EMOTIONS, AGES, TYPES, moodOf, chooseVoice, ACCENT, hashStr, isFemaleVoice, isMaleVoice } from './speechtext.js';
import { NeuralVoice, NV } from './neuralvoice/index.js';
import { nvAgeClass, nvVoiceFor } from './neuralvoice/voices.js';
import { loadBaked, bakedOn, bakedFor, BAKED } from './baked.js';      // (round 31: the Content pack's lines, baked)
import { CITY } from '../core/city.js';

// Round 22, the neural voices: how long a line's turn waits for its first piece (seconds; a story line longer: its
// speaker should not change voice), how its pieces are cut (shorter than for the browser's voices: the first words
// come sooner), how loud it is played, how a mood changes the playing speed (a little: pitch and pace together).
const NV_HOLD = 0.3, NV_HOLD_STORY = 0.9, NV_WHOLE = 56, NV_MAX = 84, NV_LEVEL = 0.9, NV_NEXT_WAIT = 2.5, NV_WARM_REST = 2.4;
// (round 23) the first piece of a line is made shorter when it can be: the first words are heard as soon as the model has
// made them (its time grows with the length), and the rest is made while they are said. Cut at a comma, a semicolon, a ? or ! or a
// dash within the first 60 %, else after the first NV_FIRST_WORDS words of a piece of more
// than NV_FIRST_LONG letters, never leaving fewer than three words for the rest.
const NV_FIRST_LONG = 34, NV_FIRST_WORDS = 4;
export function nvFirstCut(parts) {
    if (!parts.length) return parts;
    const t = parts[0].text;
    if (t.length <= NV_FIRST_LONG) return parts;
    const words = t.split(/\s+/);
    if (words.length < NV_FIRST_WORDS + 3) return parts;
    let head = '', tail = '', pause = 0.06;
    const m = /[,;?!](?=\s)|\s[-–—](?=\s)/.exec(t);
    const rest = m ? t.slice(m.index + m[0].length).trim() : '';
    if (m && m.index + 1 <= t.length * 0.6 && rest.split(/\s+/).length >= 3) { head = t.slice(0, m.index + m[0].length).trim(); tail = rest; pause = pauseAfter(head.slice(-1) === '?' || head.slice(-1) === '!' ? head.slice(-1) : ','); }
    else { head = words.slice(0, NV_FIRST_WORDS).join(' '); tail = words.slice(NV_FIRST_WORDS).join(' '); }
    return [{ text: head, pause }, { text: tail, pause: parts[0].pause }, ...parts.slice(1)];
}
const NV_EMO_RATE = { calm: 1, angry: 1, scared: 1.06, hurt: 1.03, joking: 1.02, whisper: 0.97, shout: 1.03, tired: 0.95, cold: 0.98 };

// The named people who are given their voice first, in this order, so that two of them get two
// different voices where the device has enough, and the same ones every time: the four who are
// played (a female voice for the two women), then the cast of the missions, the police radio.
const CASTING = [['Mara', true], ['Dez', false], ['Lena', true], ['Tomas', false], ['odile', true], ['hester', true], ['ines', true], ['bram', false], ['sunny', false], ['pell', false], ['ro', false], ['cass', true], ['gideon', false], ['noor', true], ['dispatch', true], ['copA', false], ['copB', false]];
const CASTING_SEX = new Map(CASTING.map(([k, f]) => [k.toLowerCase(), f]));
// Round 18: the main characters' own pitch and rate, fixed and clearly apart (at least 0.15 in
// pitch or 0.1 in rate between any two of the same sex), so that they never sound alike even
// on a device with one voice: Mara bright and quick, Lena lower and measured, Dez deep and
// quick, Tomas mid and slow; the missions' cast and the police radio in between.
const CAST_TUNE = {
    mara: { pitch: 1.34, rate: 1.08, hz: 225, formant: 1.18, bright: 1.3 },
    lena: { pitch: 1.06, rate: 0.93, hz: 188, formant: 1.06, bright: 0.8 },
    dez: { pitch: 0.7, rate: 1.1, hz: 98, formant: 0.88, bright: 1.1 },
    tomas: { pitch: 0.88, rate: 0.84, hz: 122, formant: 0.96, bright: 0.7 },
    odile: { pitch: 1.2, rate: 0.96, hz: 205, formant: 1.12, bright: 0.9 },
    hester: { pitch: 0.98, rate: 1.02, hz: 180, formant: 1.02, bright: 0.65 },
    ines: { pitch: 1.48, rate: 1.0, hz: 232, formant: 1.2, bright: 1.2 },
    bram: { pitch: 0.6, rate: 0.92, hz: 90, formant: 0.85, bright: 0.6 },
    sunny: { pitch: 1.05, rate: 1.16, hz: 135, formant: 1.0, bright: 1.3 },
    pell: { pitch: 0.82, rate: 1.0, hz: 110, formant: 0.92, bright: 0.9 },
    ro: { pitch: 1.15, rate: 0.98, hz: 140, formant: 1.02, bright: 1.0 },
    cass: { pitch: 1.26, rate: 1.14, hz: 215, formant: 1.15, bright: 1.0 },
    gideon: { pitch: 0.76, rate: 0.85, hz: 100, formant: 0.9, bright: 0.55 },
    noor: { pitch: 1.13, rate: 1.06, hz: 198, formant: 1.08, bright: 1.1 },
    dispatch: { pitch: 1.02, rate: 1.08, hz: 190, formant: 1.04, bright: 0.7 },
    copa: { pitch: 0.78, rate: 1.04, hz: 104, formant: 0.9, bright: 0.9 },
    copb: { pitch: 0.95, rate: 0.96, hz: 118, formant: 0.98, bright: 0.8 },
};

// What each kind of line is. cls is how much it matters: a line of a higher class cuts a
// lower one that is being said (the story over a reaction over chatter), never the other
// way, and a line of the same class waits its turn.
const KINDS = {
    //            priority, class, longest wait in the queue (s), pause after (s), subtitle
    story: { pri: 4, cls: 3, wait: 1e9, gap: 0.15, sub: false },
    mission: { pri: 3, cls: 3, wait: 1e9, gap: 0.15, sub: false },
    police: { pri: 2, cls: 2, wait: 2.5, gap: 3.5, sub: true },
    char: { pri: 1.6, cls: 2, wait: 2.2, gap: 2.2, sub: true },       // the played character's own remarks (class: 1 for the idle ones)
    ped: { pri: 1, cls: 2, wait: 1.6, gap: 1.4, sub: false },
    greet: { pri: 0.5, cls: 1, wait: 1.2, gap: 5, sub: false },
    dj: { pri: 0.4, cls: 0, wait: 4, gap: 0.5, sub: false },
};
const MAX_QUEUE = 4;
const HEAR = 35;                   // metres: further away a line is not said
const CUT_BEFORE = 0.7;            // a line more than this far through is left to finish, not cut
const STUCK = 8;                   // a voice that has said one piece this long gets a kick (browsers stop after about 15 s)

// Round 18: the key a townsperson's voice is chosen by. Before, it was their slot in the crowd
// ("ped12"), which the next person to walk into that slot took over, while the same person
// could come back in another slot with another voice. Now: a person of the roster (the
// modelled people) by their id, the same person every time they appear; anyone else by a
// number given to them the first time they speak, kept as long as they are about.
let nextVoiceKey = 1;
export function voiceKey(p, prefix = 'ped') {
    if (!p) return prefix;
    if (p.vkey) return p.vkey;
    const L = p.look;
    const id = L && (L.id ?? (L.seed !== undefined ? Math.round(L.seed * 1e6) : undefined));
    p.vkey = id !== undefined && id !== null ? `${prefix}:${id}` : `${prefix}#${nextVoiceKey++}`;
    return p.vkey;
}

export class Speech {
    // A: the audio system ({ settings, space, ctx, muted, ok, now(), set() }). o.synth, o.Utterance, o.wall:
    // stand-ins for the browser's (the tests give them).
    constructor(A, o = {}) {
        this.A = A;
        this.q = [];
        this.talking = null;          // the line being said: { text, kind, who, parts, ... }
        this.gapUntil = 0;
        this.kindUntil = {};          // kind -> no line of that kind before this time
        this.voices = [];
        this.recent = new Map();      // speaker -> time of their last line (no repeats)
        this.lastPick = {};           // list name -> last index (no line twice in a row)
        this.decks = {};              // list name -> a Deck (no line again within its window)
        this.said = new Map();        // text -> time it was last said (no line twice in a few seconds)
        this.profiles = new Map();    // speaker -> their voice, rate and pitch (the same every time)
        this.stats = { said: 0, spoken: 0, murmured: 0, dropped: 0, overlaps: 0, cut: 0, stalls: 0, kicks: 0, resumed: 0, parts: 0, held: 0 };
        this.clock = 0;               // seconds, the game's real time (frames), for queue waits
        this.synth = o.synth !== undefined ? o.synth : typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined' ? speechSynthesis : null;
        this.Utterance = o.Utterance || (typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null);
        this.wallNow = o.wall || (() => (typeof performance !== 'undefined' ? performance.now() / 1000 : 0));
        this.g = null;                // the game, from the first update (subtitles)
        this.subLine = null;
        this.online = o.online;       // (tests) true / false in place of navigator.onLine
        this.onVoices = () => this.loadVoices();
        this.loadVoices();
        if (this.synth && this.synth.addEventListener) { try { this.synth.addEventListener('voiceschanged', this.onVoices); this.listening = true; } catch (e) { /* old browser */ } }
        this.murmurVoice = null;
        // (round 22) the neural voices: o.nv a stand-in or null (the tests); else where there is a browser to run them
        this.nv = o.nv !== undefined ? o.nv : (typeof window !== 'undefined' && typeof Worker !== 'undefined' && A && A.settings ? new NeuralVoice(() => A.settings || {}) : null);
        // (round 31) the Content pack's baked lines: their list is read once (nothing without the pack)
        if (typeof window !== 'undefined') { try { loadBaked(); } catch (e) { /* no pack */ } }
        this.baked = BAKED;
    }

    // Let go of the one listener (the page is going away, or a test is done).
    dispose() {
        if (this.synth && this.listening && this.synth.removeEventListener) { try { this.synth.removeEventListener('voiceschanged', this.onVoices); } catch (e) { /* none */ } }
        this.listening = false;
        this.stop('dispose', true);
        if (this.nv && this.nv.dispose) this.nv.dispose();
    }

    // The device's English voices (the list arrives late in some browsers). Round 18: every
    // voice the browser has, not only the device's own: Edge and Chrome add many online voices
    // (Microsoft's "Natural" voices, Google's), used while the device is online. A local voice
    // is preferred a little (it always answers), and when the device has only one or two
    // voices the people are told apart by pitch, rate and (for the murmur) formants instead.
    loadVoices() {
        let list = [];
        try { list = this.synth ? this.synth.getVoices() || [] : []; } catch (e) { list = []; }
        const online = this.online !== undefined ? this.online : typeof navigator === 'undefined' || navigator.onLine !== false;
        const usable = list.filter((v) => v && (v.localService || online));
        this.voices = usable.filter((v) => /^en/i.test(v.lang || ''));
        if (!this.voices.length) this.voices = usable;
        this.fem = this.voices.filter(isFemaleVoice).length;
        this.masc = this.voices.filter(isMaleVoice).length;
        // the named cast each get a voice of their own (the best that suits, a different one for each
        // while the device has enough), in a fixed order: the same person has the same voice every time
        this.profiles.clear();
        this.used = new Map();
        for (const [key, female] of CASTING) this.profile(key, female);
    }
    hasVoice() { return !!(this.synth && this.voices.length); }

    // A character's voice: who is a name (a cast id, a player's name, 'cop', 'dj0' ...) or
    // a townsperson's key; female for a woman's voice; age ('child' | 'young' | 'adult' | 'elder').
    // Cached: the same every time. Round 18: the main characters have fixed, clearly
    // different pitches and rates (CAST_TUNE); everyone else a pitch, a rate and a timbre from
    // their key, spread wider when the device has few voices of that sex, so that two people
    // who share a voice still sound like two people.
    profile(who, female, age) {
        const key = String(who), h = hashStr(key), h2 = hashStr(key + '#v'), r = (k) => ((h >>> (k * 5)) & 1023) / 1023, r2 = (k) => ((h2 >>> (k * 5)) & 1023) / 1023;
        const lc = key.toLowerCase();
        const fem = female === undefined ? (CASTING_SEX.has(lc) ? CASTING_SEX.get(lc) : (h & 1) === 1) : !!female;
        const ck = key + (fem ? ':f' : ':m') + (age ? ':' + age : '');
        let p = this.profiles.get(ck);
        if (p) return p;
        const named = CASTING_SEX.has(lc);
        const voice = this.voices.length ? chooseVoice(this.voices, key, fem, ACCENT[lc] || null, named ? this.used : null, age) : null;
        if (voice && named) this.used.set(voice, (this.used.get(voice) || 0) + 1);
        // how many voices of this sex there are to spread people over: few voices, a wider spread
        const pool = Math.max(1, fem ? this.fem || 0 : this.masc || 0) || this.voices.length || 1;
        const wide = pool <= 1 ? 1.6 : pool <= 2 ? 1.35 : pool <= 4 ? 1.1 : 1;
        const tune = CAST_TUNE[lc];
        const centre = fem ? 1.22 : 0.86;
        p = {
            key, voice, female: fem, age: age || null,
            pitch: tune ? tune.pitch : Math.max(0.45, Math.min(1.75, centre + (r(1) - 0.5) * (fem ? 0.36 : 0.32) * wide)),
            rate: tune ? tune.rate : Math.max(0.78, Math.min(1.25, 1.0 + (r(2) - 0.5) * 0.24 * wide)),
            hz: tune ? tune.hz : fem ? 175 + 70 * r(3) : 92 + 55 * r(3),          // the murmur's pitch
            formant: tune ? tune.formant : (fem ? 1.12 : 0.94) * (0.9 + 0.2 * r2(1)), // the murmur's vowel formants (the size of the voice)
            bright: tune ? tune.bright : 0.6 + 0.8 * r2(2),                          // the murmur's timbre: how much of the top formant
            q: 5 + 5 * r2(3),                                                        // the murmur's formant sharpness (nasal or breathy)
        };
        if (this.profiles.size > 400) this.profiles.clear();
        this.profiles.set(ck, p);
        return p;
    }
    // (tests) the voice, pitch and rate a speaker gets, as a short text
    signature(who, female, age) { const p = this.profile(who, female, age); return `${p.voice ? p.voice.name : '-'}|${p.pitch.toFixed(2)}|${p.rate.toFixed(2)}`; }

    // A line from a list: a deck, so no line comes again within a few plays.
    pick(list, name) {
        if (!list || !list.length) return '';
        let d = this.decks[name];
        if (!d || d.lines !== list) d = this.decks[name] = new Deck(list);
        return d.draw(null, null);
    }

    // Say a line. o: { kind: 'story' | 'mission' | 'police' | 'char' | 'ped' | 'greet' | 'dj',
    // who, female, name (for the subtitle), at: {x, y, z} (where the speaker is, for the
    // volume and the murmur), sub (show a subtitle), onStart(), onEnd(), actor (game.people
    // speaks for it), emo ('calm' | 'angry' | 'scared' | 'hurt' | 'joking' | 'whisper' | 'shout' | 'tired'),
    // age ('young' | 'adult' | 'elder', or 0..1 as the roster's body.age), type ('radio' | 'cop'), cls (0..3: how much it matters) }.
    // Returns the queued line, or null when it was dropped.
    say(text, o = {}) {
        if (!text) return null;
        const kind = KINDS[o.kind] ? o.kind : 'ped', K = KINDS[kind];
        const cls = o.cls ?? K.cls;
        const line = { text, kind, pri: K.pri, cls, who: o.who ?? kind, female: o.female, name: o.name || '', at: o.at || null, sub: o.sub ?? K.sub, onStart: o.onStart, onEnd: o.onEnd, actor: o.actor || null, mood: o.mood || null, emo: o.emo || null, age: typeof o.age === 'number' ? nvAgeClass(o.age) : o.age || null, type: o.type || null, pitch: o.pitch || 0, t: this.clock + (o.delay || 0), spoken: false };
        // the same townsperson does not speak again so soon
        if (kind === 'ped' || kind === 'greet') {
            const last = this.recent.get(line.who);
            if (last !== undefined && this.clock - last < 8) { this.stats.dropped++; return null; }
        }
        // the same words are not said twice in a few seconds (a story line is said whenever it comes)
        if (cls < 3) {
            const before = this.said.get(text);
            if (before !== undefined && this.clock - before < 20) { this.stats.dropped++; return null; }
        }
        if (line.at && this.A.space && cls < 3) {
            const L = this.A.space.L;
            if (Math.hypot(line.at.x - L.x, line.at.z - L.z) > HEAR) { this.stats.dropped++; return null; }
        }
        // one voice at a time for one speaker: a second line from the same speaker waits behind the first
        // (or, when it matters more, takes its place in the queue)
        if (cls < 3) {
            const dup = this.q.findIndex((l) => l.who === line.who);
            if (dup >= 0) {
                if (this.q[dup].cls >= line.cls) { this.stats.dropped++; return null; }
                const gone = this.q.splice(dup, 1)[0]; this.stats.dropped++; if (gone.onEnd) gone.onEnd(false);
            }
        }
        // a line that matters more cuts what is being said, unless that is nearly said already
        const cur = this.talking;
        if (cur && line.cls > cur.cls) {
            if (this.progress(cur) < CUT_BEFORE || line.cls >= 3) this.stop('cut');
            else this.stats.held++;
        }
        // the queue: by priority, then in order; the least is let go when it is full
        const q = this.q;
        if (q.length >= MAX_QUEUE) {
            let worst = 0;
            for (let i = 1; i < q.length; i++) if (q[i].pri <= q[worst].pri) worst = i;
            if (q[worst].pri >= line.pri) { this.stats.dropped++; return null; }
            const gone = q.splice(worst, 1)[0]; this.stats.dropped++; if (gone.onEnd) gone.onEnd(false);
        }
        let at = q.length;
        while (at > 0 && q[at - 1].pri < line.pri) at--;
        q.splice(at, 0, line);
        this.nvAsk(line);
        return line;
    }

    // ---------------------------------------------------------------- the neural voices (round 22)
    // Ask for the line's pieces in the speaker's neural voice, as soon as the line is queued (they are made in a
    // worker while the line waits its turn). Nothing happens where the neural voices are not running.
    nvAsk(line) {
        const nv = this.nv, s = this.A.settings || {};
        // (round 31) a story line the Content pack has baked in this speaker's voice: its clip, in every edition
        if (s.speech !== false && line.kind === 'story' && bakedOn() && this.A.ctx) {
            try {
                const p = line.prof || (line.prof = this.profile(line.who, line.female, undefined));
                const voice = nvVoiceFor(line.who, p.female, undefined, CITY, false), e = bakedFor(voice.id, line.text, this.A.ctx);
                if (e) { line.nv = { voice, baked: true, parts: [{ text: line.text, pause: 0, e }] }; return; }
            } catch (e) { /* the usual ways */ }
        }
        if (!nv || !nv.ready || s.speech === false) return;
        try {
            const p = line.prof || (line.prof = this.profile(line.who, line.female, line.age === 'elder' || line.age === 'child' ? line.age : undefined));
            // (the speaker's age: given with the line, else what the actor's look says: 0..1 as the roster's body.age,
            // or years)
            let age = line.age;
            if (!age && line.actor) { const L = line.actor.look, v = L && (typeof L.age === 'number' ? L.age : L.body && typeof L.body.age === 'number' ? L.body.age : undefined); if (v !== undefined) age = nvAgeClass(v > 1.5 ? (v - 18) / 60 : v); }
            const voice = nv.voice(line.who, p.female, age, line.kind === 'ped' || line.kind === 'greet');
            const pri = line.cls * 10 + line.pri;
            const parts = nvFirstCut(chunks(line.text, NV_WHOLE, NV_MAX)).map((c) => ({ text: c.text, pause: c.pause, e: null }));
            for (let i = 0; i < parts.length; i++) parts[i].e = nv.request(speakable(parts[i].text), voice, pri + (i === 0 ? 3 : -i * 0.5));
            if (parts.length && parts[0].e) line.nv = { voice, parts };
        } catch (e) { line.nv = null; }
    }
    // Are the neural voices running (their files found, the worker started, not switched off)?
    nvReady() { const nv = this.nv; return !!(nv && nv.ready && (this.A.settings || {}).speech !== false); }
    // Make these lines ahead in a speaker's neural voice (the played character's remarks: game/charvoice.js), one piece
    // at a time and only while nothing else is being made or waiting, with a rest after each (about half a processor
    // core while it lasts; a line kept from an earlier start is not made again). o: { who, female, age }.
    // False where the neural voices are not running (ask again later).
    nvWarm(texts, o = {}) {
        const nv = this.nv;
        if (!this.nvReady() || !texts) return false;
        const p = this.profile(o.who, o.female, undefined);
        const list = [];
        for (const t of texts) for (const c of chunks(t, NV_WHOLE, NV_MAX)) list.push(speakable(c.text));
        this.warm = { voice: nv.voice(o.who, p.female, o.age, false), list, i: 0, next: 0, made: 0 };
        return true;
    }
    nvWarmStep(now) {
        const w = this.warm, nv = this.nv;
        if (!nv || !nv.ready) { if (nv && nv.started && !nv.loading) this.warm = null; return; }
        if (now < w.next || !nv.idle || this.q.length) return;
        let skipped = 0;
        while (w.i < w.list.length && skipped < 24 && nv.known(w.list[w.i], w.voice)) { w.i++; skipped++; }
        if (w.i >= w.list.length) { this.warm = null; return; }
        if (skipped >= 24) return;
        nv.request(w.list[w.i++], w.voice, -100);
        w.made++; w.next = now + NV_WARM_REST;
    }
    // The line's turn has come: does it wait a moment longer for its neural voice?
    nvHold(line, now) {
        const e = line.nv && line.nv.parts[0].e;
        if (!e || e.state !== 'pending' || (!line.nv.baked && (!this.nv || !this.nv.ready))) return false;
        if (line.nvDue === undefined) line.nvDue = now;
        return now - line.nvDue < (line.cls >= 3 ? NV_HOLD_STORY : NV_HOLD);
    }
    // Play piece i of a neural line through the voice emitter (where the speaker is) or close by. False: it cannot.
    nvPlay(line, i) {
        const A = this.A, ctx = A.ctx, part = line.nv.parts[i], e = part.e;
        if (!ctx || !e || e.state !== 'ready') return false;
        const m = this.murmurVoice || (this.murmurVoice = this.makeMurmur());
        if (!m) return false;
        try {
            const buf = ctx.createBuffer(1, e.pcm.length, e.sr), ch = buf.getChannelData(0), pcm = e.pcm;
            for (let k = 0; k < pcm.length; k++) ch[k] = pcm[k] / 32768;
            const src = ctx.createBufferSource();
            src.buffer = buf; src.playbackRate.value = line.nvRate;
            if (!m.nv) { m.nv = ctx.createGain(); m.nv.connect(m.out); }
            m.nv.gain.value = line.vol * NV_LEVEL;
            src.connect(m.nv);
            const t0 = A.now() + 0.02;
            src.start(t0);
            if (line.at) { m.em.set(line.at.x, (line.at.y || 0) + 1.6, line.at.z, 1.5); A.set(m.dry.gain, 0, 0.02); }
            else { m.em.off(); A.set(m.dry.gain, 0.8, 0.02); }
            const secs = e.secs / line.nvRate;
            line.nvSrc = src; line.nvAt = t0; line.nvEnv = e.env; line.nvPart = e; e.playing = true;
            line.pi = i; line.phase = 'speak'; line.partT = this.clock; line.guard = this.clock + secs + 0.04;
            this.stats.parts++;
            if (line.sub) this.showSub(line, line.nv.parts.length > 1 ? part.text : line.text, Math.max(1.6, secs + 0.5));
            return true;
        } catch (err) { return false; }
    }
    nvStop(line) {
        const src = line.nvSrc;
        if (src) { try { src.stop(); src.disconnect(); } catch (e) { /* ended already */ } }
        if (line.nvPart) line.nvPart.playing = false;
        line.nvSrc = null; line.nvEnv = null; line.nvPart = null;
    }
    // How open the speaker's mouth is now, 0..1. who: the line (as say() returned it), the speaker's key (line.who),
    // the actor given with the line, or nothing for whoever is speaking. 0 when that speaker is not speaking.
    // A neural line: from the loudness of its sound (50 values a second, read at the sound's own clock). A line said
    // by the browser's voice or the murmur has no sound the game can read: a syllable-like movement instead.
    mouthAt(who) {
        const l = this.talking;
        if (!l || (who !== undefined && who !== null && who !== l && who !== l.who && who !== l.actor)) return 0;
        if (l.phase === 'gap') return 0;
        const env = l.nvEnv;
        if (env) {
            const x = (this.A.now() - l.nvAt) * l.nvRate * 50;
            if (x < 0 || x >= env.length - 1) return 0;
            const k = x | 0, f = x - k;
            return (env[k] * (1 - f) + env[k + 1] * f) / 255;
        }
        const t = this.clock - (l.partT || l.started || 0);
        return Math.max(0, Math.min(1, (0.25 + 0.75 * Math.abs(Math.sin(t * 13.2))) * (0.55 + 0.45 * Math.sin(t * 4.3 + 1.1))));
    }
    // Is that mouth movement the line's real sound (a neural line) or the stand-in?
    mouthIsReal(who) { const l = this.talking; return !!(l && l.nvEnv && (who === undefined || who === null || who === l || who === l.who || who === l.actor)); }
    // The whole envelope of the piece being said, for whoever wants to look ahead: { env: Uint8Array (0..255, 50 a
    // second), hz: 50, at: seconds into it now, secs: its length as played } or null (no neural line being said).
    mouthEnvelope(who) {
        const l = this.talking;
        if (!this.mouthIsReal(who)) return null;
        const o = this.mouthOut || (this.mouthOut = { env: null, hz: 50, at: 0, secs: 0 });
        o.env = l.nvEnv; o.at = (this.A.now() - l.nvAt) * l.nvRate; o.secs = l.nvEnv.length / 50 / l.nvRate;
        return o;
    }

    // How far through its time a line is being said (0..1)
    progress(l) { return l && l.est ? Math.max(0, Math.min(1, (this.clock - l.started) / l.est)) : 0; }

    // Is this line (or any, with no argument) still being said or waiting?
    busy(line) { return line ? this.talking === line || this.q.includes(line) : !!this.talking || this.q.length > 0; }

    // Stop what is being said (and, with all, everything waiting).
    stop(why = 'stop', all = false) {
        const cur = this.talking;
        if (cur) {
            this.talking = null;
            this.detach(cur);
            if (cur.spoken && this.synth) { try { this.synth.cancel(); } catch (e) { /* none */ } }
            if (cur.murmur) this.hush();
            if (cur.neural) { this.nvStop(cur); this.hush(); }
            if (why === 'cut') this.stats.cut++;
            this.finish(cur);
        }
        if (all) { for (const l of this.q) if (l.onEnd) l.onEnd(false); this.q.length = 0; }
    }
    finish(cur) {
        this.gapUntil = this.clock + KINDS[cur.kind].gap * 0.25 + 0.12;
        this.kindUntil[cur.kind] = this.clock + KINDS[cur.kind].gap;
        this.clearSub(cur);
        if (cur.onEnd) { try { cur.onEnd(true); } catch (e) { /* the caller's */ } }
    }
    // Let go of the utterance's handlers (a finished one must not keep the line alive or fire late)
    detach(line) {
        const u = line.u;
        if (u) { u.onend = u.onerror = u.onstart = u.onboundary = null; line.u = null; }
    }

    // ---------------------------------------------------------------- subtitles
    // A subtitle lasts as long as the line is said: it appears when the voice starts (each
    // piece of a long line with its own words) and goes when the voice ends.
    showSub(line, text, secs) {
        const ui = this.g && this.g.ui;
        if (!ui || !ui.subtitle) return;
        // (a story or mission subtitle that is up is not overwritten by a reaction or chatter: the voice still speaks)
        if (ui.subTimer > 0 && ui.subCur && ui.subCur !== this.subText && (KINDS[line.kind] ? KINDS[line.kind].pri : 0) < 3) return;
        ui.subtitle(text, secs, line.name);
        this.subLine = line; this.subText = text;
    }
    clearSub(line) {
        if (this.subLine !== line) return;
        this.subLine = null;
        const ui = this.g && this.g.ui;
        // (only if nobody else has put up a subtitle since)
        if (ui && ui.subtitle && (ui.subCur === undefined || ui.subCur === this.subText)) ui.subtitle('');
    }

    // Every frame (the game's real time; paused: everything stops).
    update(dt, game) {
        if (game) this.g = game;
        // (wall-clock seconds: the queue's waits and the guards are real time, however slow the frames)
        const wall = this.wallNow();
        this.clock += this.wall ? Math.max(0, Math.min(1, wall - this.wall)) : dt;
        this.wall = wall;
        const now = this.clock;
        if (game && game.state === 'paused' && (this.talking || this.q.length)) { this.stop('pause', true); return; }
        // (round 22: the neural voices start, once, when the game is first played: not during the loading)
        if (this.nv && !this.nv.started && game && game.state === 'playing') this.nv.start();
        if (this.warm) this.nvWarmStep(now);
        const cur = this.talking;
        if (cur) {
            if (!this.advance(cur, now)) return;
            this.talking = null;
            this.finish(cur);
        }
        // waited too long: dropped (the wait counts from the first frame that saw the line: a
        // frame that took seconds does not drop everything that was said meanwhile)
        for (let i = this.q.length - 1; i >= 0; i--) {
            const l = this.q[i];
            if (!l.seen) { l.seen = true; if (l.t < now) l.t = now; continue; }
            if (now - l.t > KINDS[l.kind].wait) { this.q.splice(i, 1); this.stats.dropped++; if (l.onEnd) l.onEnd(false); }
        }
        if (now < this.gapUntil || !this.q.length) return;
        // the first line whose kind may speak now
        let k = -1;
        for (let i = 0; i < this.q.length; i++) if (!(now < (this.kindUntil[this.q[i].kind] || 0)) && this.q[i].t <= now) { k = i; break; }
        if (k < 0) return;
        if (this.q[k].nv && this.nvHold(this.q[k], now)) return;         // (its neural voice is a moment away)
        const line = this.q.splice(k, 1)[0];
        this.begin(line, game);
    }

    // Carry the line on: its piece ended, a pause between pieces is over, the voice has stopped
    // answering. True when the line is over.
    advance(cur, now) {
        const synth = this.synth;
        if (cur.neural) {                                   // (a neural line: its pieces one after another)
            const parts = cur.nv.parts;
            if (cur.phase === 'gap') {
                if (now < cur.gapEnd) return false;
                const next = parts[cur.pi + 1].e;
                if (next && next.state === 'ready' && this.nvPlay(cur, cur.pi + 1)) return false;
                // (the next piece is still being made: a longer pause; it failed, or takes too long: the line ends here)
                return !next || next.state !== 'pending' || now > cur.gapEnd + NV_NEXT_WAIT;
            }
            if (now < cur.guard) return false;
            this.nvStop(cur);
            if (cur.pi < parts.length - 1) { cur.phase = 'gap'; cur.gapEnd = now + (parts[cur.pi].pause || 0.1); return false; }
            this.hush();
            return true;
        }
        if (cur.timed) {                                    // (a murmur, or no sound: it takes its time)
            if (now > cur.guard) { if (cur.murmur) this.hush(); return true; }
            return false;
        }
        if (cur.phase === 'gap') {
            if (now >= cur.gapEnd) this.speakPart(cur, cur.pi + 1);
            return false;
        }
        // the voice is speaking a piece
        if (cur.partEnd) { cur.partEnd = false; this.detach(cur); return this.nextPart(cur, now); }
        if (now > cur.guard) {
            // the voice never said it had ended (browsers do this): stop it and go on
            this.stats.stalls++;
            this.detach(cur);
            if (synth) { try { synth.cancel(); } catch (e) { /* none */ } }
            return this.nextPart(cur, now);
        }
        if (synth && cur.spoken) {
            // paused by the browser (a tab in the background, a stuck state): let it speak
            let paused = false;
            try { paused = !!synth.paused; } catch (e) { paused = false; }
            if (paused && now - cur.partT > 0.8 && now - (cur.resumeT || 0) > 1) { cur.resumeT = now; this.stats.resumed++; try { synth.resume(); } catch (e) { /* none */ } }
            // one piece said for too long: the pause and resume that keeps Chrome's voice from stopping at 15 s
            else if (now - cur.partT > STUCK && now - (cur.kickT || cur.partT) > STUCK) { cur.kickT = now; this.stats.kicks++; try { synth.pause(); synth.resume(); } catch (e) { /* none */ } }
        }
        return false;
    }
    nextPart(cur, now) {
        if (cur.pi < cur.parts.length - 1) {
            cur.phase = 'gap'; cur.gapEnd = now + (cur.parts[cur.pi].pause || 0.1); cur.guard = cur.gapEnd + 5;
            return false;
        }
        return true;
    }

    begin(line, game) {
        const A = this.A, s = A.settings || {};
        const p = line.prof || (line.prof = this.profile(line.who, line.female, line.age === 'elder' || line.age === 'child' ? line.age : undefined));
        // how it is said: the speaker's own voice, then the mood, the age and the kind of speaker
        const emo = EMOTIONS[line.emo || line.mood && EMOTIONS[line.mood] && line.mood || moodOf(line.text)] || EMOTIONS.calm;
        const age = AGES[line.age] || AGES.adult, typ = TYPES[line.type] || TYPES.person;
        // (round 18: a pitch given with the line, e.g. a townsperson's look, nudges the speaker's own pitch instead of
        // replacing it: before, everyone of a sex was said within 0.1 of the same pitch)
        let pitch = line.pitch ? Math.max(0.45, Math.min(1.75, p.pitch * Math.max(0.85, Math.min(1.15, line.pitch / (p.female ? 1.18 : 0.86))))) : p.pitch;
        pitch = Math.max(0.3, Math.min(1.9, pitch * emo.pitch * age.pitch * typ.pitch));
        const rate = Math.max(0.5, Math.min(1.6, p.rate * emo.rate * age.rate * typ.rate));
        line.rate = rate;
        // the line cut into pieces a voice can say in one go, with the pauses between
        line.parts = chunks(line.text).map((c) => ({ text: c.text, say: speakable(c.text), pause: c.pause }));
        let est = 0;
        for (const c of line.parts) est += estimate(c.say, rate) + c.pause;
        // (round 22) the neural voice says it if its first piece is made; else the present voice does
        let neural = false;
        if (line.nv) {
            const first = line.nv.parts[0].e;
            neural = !!((line.nv.baked || (this.nv && this.nv.ready)) && s.speech !== false && first && first.state === 'ready' && A.ctx && A.space);
            if (neural) {
                // (how it is played: the voice's own pitch, the mood, and a nudge from a pitch given with the line)
                line.nvRate = line.nv.voice.rate * (NV_EMO_RATE[line.emo || line.mood && EMOTIONS[line.mood] && line.mood || moodOf(line.text)] || 1)
                    * (line.pitch ? Math.max(0.97, Math.min(1.03, line.pitch / (p.female ? 1.18 : 0.86))) : 1);
                est = 0;
                for (const c of line.nv.parts) est += (c.e && c.e.state === 'ready' ? c.e.secs / line.nvRate : estimate(c.text, rate)) + c.pause;
            } else { NV.stats.fellBack++; line.nv = null; }
        }
        line.est = est;
        line.started = this.clock;
        line.guard = this.clock + est * 1.8 + 1.5;
        // how loud: the Voices volume, the sound volume, and how far away
        let near = 1;
        if (line.at && A.space) { const L = A.space.L, d = Math.hypot(line.at.x - L.x, line.at.z - L.z); near = d <= 4 ? 1 : Math.max(0, 4 / d - 0.08); }
        const chan = line.kind === 'dj' ? Math.min(1, (s.music ?? 0.5) * 1.6) : (s.voices ?? 0.9);       // (the DJ is the radio: the Music volume)
        const vol = Math.max(0, Math.min(1, (A.muted ? 0 : (s.volume ?? 0.8)) * chan * near * 1.15 * emo.vol));
        line.vol = vol; line.pitchUsed = pitch;
        if (this.talking) this.stats.overlaps++;
        this.talking = line;
        this.stats.said++;
        this.said.set(line.text, this.clock);
        if (this.said.size > 300) this.said.clear();
        if (line.who !== undefined && (line.kind === 'ped' || line.kind === 'greet')) this.recent.set(line.who, this.clock);
        if (this.recent.size > 200) this.recent.clear();
        if (line.actor && game && game.people && game.people.speak) game.people.speak(line.actor, est + 0.3, line.mood || (line.kind === 'ped' ? 'angry' : 'talk'), line.text);
        else if (line.kind === 'char' && game && game.people && game.people.speakPlayer) game.people.speakPlayer(est, line.text);      // (round 22: the played character's mouth moves with their own lines)
        if (line.onStart) { try { line.onStart(line); } catch (e) { /* the caller's */ } }
        if (vol <= 0.001) { this.timed(line, est, true); return; }          // silent: the line still takes its time (and its subtitle)
        if (neural) {
            line.neural = true;
            if (this.nvPlay(line, 0)) { this.stats.neural = (this.stats.neural || 0) + 1; NV.stats.played++; if (line.nv && line.nv.baked) BAKED.played++; return; }
            line.neural = false; line.nv = null; NV.stats.fellBack++;
        }
        if (this.hasVoice() && p.voice && s.speech !== false && this.Utterance) {
            line.spoken = true;
            line.voice = p.voice; line.pitchU = pitch; line.rateU = rate;
            this.stats.spoken++;
            if (this.speakPart(line, 0)) return;
            line.spoken = false;
        }
        // no voice on the device: a murmur from where the speaker is
        this.murmur(line, p, line.text.split(/\s+/).length, vol);
        this.timed(line, est, line.sub);
    }
    // a line that is not said by a voice: it takes its estimated time, with its subtitle
    timed(line, est, sub) {
        line.timed = true;
        line.guard = this.clock + est;
        if (sub) this.showSub(line, line.text, Math.max(2, est + 0.6));
    }

    // Say piece i of the line. False when the voice would not take it.
    speakPart(line, i) {
        const synth = this.synth, part = line.parts[i];
        line.pi = i; line.phase = 'speak'; line.partEnd = false; line.partT = this.clock; line.kickT = 0;
        this.stats.parts++;
        const secs = estimate(part.say, line.rateU);
        line.guard = this.clock + secs * 1.8 + 1.5;
        // (what the subtitle says: the whole line, or when it is a long one the piece being said)
        if (line.sub) this.showSub(line, line.parts.length > 1 ? part.text : line.text, Math.max(1.6, secs + 0.5));
        try {
            // a browser that is paused, or still has an old utterance, says nothing new
            let paused = false, busy = false;
            try { paused = !!synth.paused; busy = !!(synth.speaking || synth.pending); } catch (e) { /* none */ }
            if (busy && i === 0) synth.cancel();
            if (paused) synth.resume();
            const u = new this.Utterance(part.say);
            u.voice = line.voice; u.lang = line.voice.lang; u.pitch = line.pitchU; u.rate = line.rateU; u.volume = line.vol;
            u.onend = u.onerror = () => { if (line.u === u) line.partEnd = true; };
            line.u = u;
            synth.speak(u);
            return true;
        } catch (e) { line.u = null; return false; }
    }

    // ---------------------------------------------------------------- the murmur
    // One long-lived voice: a buzz through three formant bands into a spatial emitter.
    makeMurmur() {
        const A = this.A, ctx = A.ctx;
        if (!ctx || !A.space) return null;
        const m = {};
        m.osc = ctx.createOscillator(); m.osc.type = 'sawtooth'; m.osc.frequency.value = 140;
        m.env = ctx.createGain(); m.env.gain.value = 0;
        m.out = ctx.createGain(); m.out.gain.value = 1;
        m.f = [0, 1, 2].map((i) => { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = [700, 1200, 2600][i]; f.Q.value = [6, 8, 9][i]; return f; });
        const g = [0.9, 0.6, 0.25];
        m.osc.connect(m.env);
        m.k = [];
        m.f.forEach((f, i) => { const k = ctx.createGain(); k.gain.value = g[i] * 3; m.k.push(k); m.env.connect(f).connect(k).connect(m.out); });
        m.osc.start();
        m.em = A.space.emitter('voice');
        m.out.connect(m.em.input);
        m.dry = ctx.createGain(); m.dry.gain.value = 0;
        m.out.connect(m.dry).connect(A.dry);
        return m;
    }
    murmur(line, p, words, vol) {
        const A = this.A;
        if (!A.ok || !A.ctx) return;
        const m = this.murmurVoice || (this.murmurVoice = this.makeMurmur());
        if (!m) return;
        this.stats.murmured++;
        line.murmur = true;
        const t0 = A.now() + 0.03, syl = Math.max(2, Math.round(words * 1.4)), each = Math.min(0.24, line.est / syl);
        const VOW = [[730, 1090, 2440], [530, 1840, 2480], [300, 2200, 3000], [570, 840, 2410], [440, 1020, 2240]];
        const fq = m.osc.frequency, g = m.env.gain;
        fq.cancelScheduledValues(t0); g.cancelScheduledValues(t0);
        // (round 18) the speaker's timbre: formant sharpness and how much of the top formant
        if (m.k) { A.set(m.k[2].gain, 0.25 * 3 * (p.bright || 1), 0.02); for (let k = 0; k < 3; k++) A.set(m.f[k].Q, (p.q || 7) * [0.8, 1, 1.1][k], 0.02); }
        for (let i = 0; i < syl; i++) {
            const t = t0 + i * each, v = VOW[(hashStr(line.text) + i * 7) % VOW.length];
            const up = i === syl - 1 && line.text.endsWith('?') ? 1.25 : 1;
            fq.setTargetAtTime(p.hz * (1 + 0.12 * Math.sin(i * 1.7)) * up, t, 0.03);
            for (let k = 0; k < 3; k++) m.f[k].frequency.setTargetAtTime(v[k] * (p.formant || (p.female ? 1.15 : 1)), t, 0.02);
            g.setTargetAtTime(0.09 * vol, t, 0.012);
            g.setTargetAtTime(0.0, t + each * 0.7, 0.02);
        }
        g.setTargetAtTime(0, t0 + syl * each, 0.03);
        // from the speaker's place, or close by when there is none
        if (line.at) { m.em.set(line.at.x, (line.at.y || 0) + 1.6, line.at.z, 1.5); A.set(m.dry.gain, 0, 0.02); }
        else { m.em.off(); A.set(m.dry.gain, 0.8, 0.02); }
        this.murmurEnd = t0 + syl * each + 0.2;
    }
    hush() {
        const m = this.murmurVoice, A = this.A;
        if (!m) return;
        const now = A.now();
        m.env.gain.cancelScheduledValues(now); m.env.gain.setTargetAtTime(0, now, 0.02);
        m.em.off();
    }
}
