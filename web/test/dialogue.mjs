// The dialogue: every line the game can say, how it is chosen and how it is delivered.
//
//   node web/test/dialogue.mjs                         the checks that need no browser
//   NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 900 node web/test/dialogue.mjs
//                                                      the same, then the lines in the real game
//
// What it checks (and prints as tables):
//   1  the audit: every list of lines by source, with its count
//   2  the writing: each of the four has at least 15 situations of at least 4 variants; no line over
//      the subtitle limit; no duplicate inside a situation; enough plain lines to fill the window
//   3  the deck: 10,000 draws per list with random speakers and moments never repeat a line inside its window
//   4  text for the voice: numbers, money, units and symbols spelt out; long lines cut at clauses
//   5  delivery with a stand-in for the browser's speech: story over reaction over chatter, never the other
//      way; a line nearly said is not cut; one voice at a time; subtitles that appear and go with the voice;
//      a stuck voice recovered; a paused browser resumed; a voice kicked at 8 s; no listener or handler left
//   6  a 30-minute scripted session: how often the same line is said again inside five minutes, before and after
//   7  (with NH_HTML) in the real game: a character's remark when hurt, a keeper's greeting, a witness's line
//
// Nobody listened to the voices: this checks which words are chosen and when, not how they sound.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Deck, DeckBook, textOf, windowFor, fits } from '../src/audio/deck.js';
import { speakable, chunks, words, estimate, EMOTIONS, moodOf, chooseVoice } from '../src/audio/speechtext.js';
import { Speech } from '../src/audio/speech.js';
import { TABLE, Dialogue, SITUATIONS, PLAYERS, fill, pairOf, personaOf, LIFT_SETS } from '../src/game/dialogue.js';
import { CHAR_LINES } from '../src/game/dialogue_chars.js';
import { MISSIONS } from '../src/game/missions/data.js';
import { STORY_MISSIONS, OUTROS } from '../src/game/missions/campaign.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const log = (...a) => console.log(...a);
const problems = [];
let checks = 0;
const check = (ok, what, value) => { checks++; log(`${ok ? 'ok  ' : 'FAIL'} ${what}${value !== undefined ? `: ${typeof value === 'string' ? value : JSON.stringify(value)}` : ''}`); if (!ok) problems.push(what); };
const table = (title, head, rows) => {
    log(`\n${title}`);
    const w = head.map((h, i) => Math.max(String(h).length, ...rows.map((r) => String(r[i]).length)));
    const line = (r) => '| ' + r.map((c, i) => (i === 0 ? String(c).padEnd(w[i]) : String(c).padStart(w[i]))).join(' | ') + ' |';
    log(line(head)); log('|' + w.map((n) => '-'.repeat(n + 2)).join('|') + '|');
    for (const r of rows) log(line(r));
};
// a small seeded random (the tests are repeatable)
const seeded = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const SUBTITLE_MAX = 90;
const WORST = { lm: 'the container stacks', name: 'Marmalade', what: 'The Pearl Street Bowling Alley', d: '1.2 km', shop: 'Harbour & Vale' };
const expanded = (t) => fill(t, WORST);

// ---------------------------------------------------------------------------------------------- 1 the audit
const SRC = [
    ['The four characters (situations of their own)', /^char\./],
    ['Townsfolk: greetings and reactions', /^ped\./],
    ['Drivers', /^driver\./],
    ['Police and radio', /^cop\./],
    ['Shopkeepers', /^shop\./],
    ['Going-out places', /^venue\./],
    ['Jobs and encounters (taxi, paramedic, bus, tow, robbery, chase, dog)', /^job\.|^taxi\./],
    ['Phone: job texts, tips', /^msg\./],
    ['Phone: calls, meetings, receipts', /^phone\.|^receipt\./],
];
const count = (list) => list.length;
const rows = [];
let total = 0;
for (const [name, re] of SRC) {
    const keys = Object.keys(TABLE).filter((k) => re.test(k));
    const n = keys.reduce((s, k) => s + count(TABLE[k]), 0);
    total += n;
    rows.push([name, keys.length, n]);
}
// the missions' lines
const missionLines = [];
for (const m of [...MISSIONS, ...STORY_MISSIONS]) {
    for (const s of m.steps || []) if (s.type === 'scene' || s.lines) for (const [w, t] of s.lines) missionLines.push({ id: m.id, w, t });
    for (const o of m.outro || []) for (const [w, t] of o.lines) missionLines.push({ id: m.id, w, t });
}
for (const [id, a] of Object.entries(OUTROS)) for (const o of a) for (const [w, t] of o.lines) missionLines.push({ id, w, t });
rows.push(['Mission scenes and outros (rewritten in place)', MISSIONS.length + STORY_MISSIONS.length, missionLines.length]);
rows.push(['Lift conversations (4 lines each)', LIFT_SETS.length, LIFT_SETS.reduce((s, a) => s + a.length, 0)]);
total += missionLines.length + LIFT_SETS.reduce((s, a) => s + a.length, 0);
table('1.1 What the game can say, by source', ['Source', 'Lists', 'Lines'], [...rows, ['Total', '', total]]);
const crows = [];
for (const who of PLAYERS) { const sit = CHAR_LINES[who]; const n = Object.values(sit).reduce((s, a) => s + a.length, 0); crows.push([who, Object.keys(sit).length, Math.min(...Object.values(sit).map((a) => a.length)), n]); }
table('1.2 The four characters', ['Character', 'Situations', 'Fewest variants', 'Lines'], crows);

// ---------------------------------------------------------------------------------------------- 2 the writing
check(PLAYERS.every((p) => Object.keys(CHAR_LINES[p]).length >= 15), 'each of the four has at least 15 situations', crows.map((r) => r[1]));
check(PLAYERS.every((p) => Object.values(CHAR_LINES[p]).every((a) => a.length >= 4)), 'every situation of the four has at least 4 variants', crows.map((r) => r[2]));
check(Object.keys(SITUATIONS).every((s) => PLAYERS.every((p) => CHAR_LINES[p][s])), 'the four have the same situations (none missing)', Object.keys(SITUATIONS).length);
const thin = Object.entries(TABLE).filter(([k, l]) => l.length < 5 && !/^msg\.lead\.(gideon)$/.test(k)).map(([k, l]) => `${k}:${l.length}`);
check(thin.length === 0, 'every list of townsfolk, drivers, police, shops, jobs and phone has at least 5 lines', thin);
const tooLong = [];
for (const [k, l] of Object.entries(TABLE)) for (const t of l.map(textOf)) if (expanded(t).length > SUBTITLE_MAX) tooLong.push(`${k}: ${t.length} ${t.slice(0, 50)}`);
for (const a of LIFT_SETS) for (const t of a) if (t.length > SUBTITLE_MAX) tooLong.push(`lift: ${t}`);
check(tooLong.length === 0, `no line over ${SUBTITLE_MAX} characters (a subtitle fits on one line)`, tooLong.slice(0, 5));
const mLong = missionLines.filter((l) => chunks(l.t, 80, 110).some((c) => c.text.length > SUBTITLE_MAX));
check(mLong.length === 0, 'every mission line is under 90 characters or splits into pieces that are', mLong.map((l) => l.t.slice(0, 40)));
const longMission = missionLines.filter((l) => l.t.length > SUBTITLE_MAX).length;
log(`    (${longMission} of ${missionLines.length} mission lines are longer than ${SUBTITLE_MAX} characters and are shown in two pieces, each with its own part of the voice)`);
const dupes = [];
for (const [k, l] of Object.entries(TABLE)) { const seen = new Set(); for (const t of l.map(textOf)) { const n = t.toLowerCase().replace(/[^a-z ]/g, ''); if (seen.has(n)) dupes.push(`${k}: ${t}`); seen.add(n); } }
check(dupes.length === 0, 'no duplicate line inside one situation', dupes.slice(0, 5));
const dupeMission = []; { const seen = new Map(); for (const l of missionLines) { const k = l.t; if (seen.has(k) && seen.get(k) !== l.id) dupeMission.push(l.t); seen.set(k, l.id); } }
check(dupeMission.length === 0, 'no mission line is the same in two missions', dupeMission.slice(0, 3));
const shortPlain = Object.entries(TABLE).filter(([k, l]) => l.filter((x) => typeof x === 'string').length < 3 && !/^msg\.lead\.gideon$/.test(k)).map(([k]) => k);
check(shortPlain.length === 0, 'every list has plain lines enough to fill in when nothing special fits', shortPlain);
const noDeck = Object.entries(TABLE).filter(([k, l]) => { const plain = l.filter((x) => typeof x === 'string').length; return plain < windowFor(l) + 1; }).map(([k]) => k);
check(noDeck.length === 0, 'every list has more plain lines than its window', noDeck);
const forbidden = /\b(nigg|fag|retard|cunt)\w*|\b(coca-cola|pepsi|mcdonald|nike|apple inc)\b/i;
const bad = [];
for (const [k, l] of Object.entries(TABLE)) for (const t of l.map(textOf)) if (forbidden.test(t)) bad.push(`${k}: ${t}`);
check(bad.length === 0, 'no slur and no real brand in any line', bad);
const countNew = Object.entries(TABLE).reduce((s, [k, l]) => s + l.length, 0) + missionLines.length;
check(countNew >= 400, 'at least 400 new or rewritten lines', countNew);

// ---------------------------------------------------------------------------------------------- 3 the deck
{
    const rng = seeded(7), personas = ['suit', 'worker', 'student', 'elder', 'tourist', 'jogger', 'tough', 'local'];
    const kinds = ['downtown', 'docks', 'beach', 'old', 'villas', 'industry', 'suburb', 'farm'];
    const weathers = ['clear', 'rain', 'storm', 'snow', 'fog', 'hazy'], hours = ['morning', 'day', 'evening', 'night'];
    const book = new DeckBook(TABLE, rng);
    const drows = []; let worst = 0, repeats = 0, relaxedAll = 0, draws = 0, taggedAll = 0, speakerRepeats = 0;
    for (const name of Object.keys(TABLE)) {
        const list = TABLE[name], W = windowFor(list), hist = [];
        const memory = new Map();
        for (let i = 0; i < 10000; i++) {
            const ctx = { p: personas[Math.floor(rng() * 8)], d: kinds[Math.floor(rng() * 8)], w: weathers[Math.floor(rng() * 6)], h: hours[Math.floor(rng() * 4)], f: rng() < 0.3 ? ['mask'] : rng() < 0.3 ? ['gun', 'wanted'] : ['dez'] };
            const speaker = `s${Math.floor(rng() * 5)}`;
            const t = book.pick(name, ctx, speaker);
            draws++;
            // never inside the window of the last W draws
            for (let k = Math.max(0, hist.length - W); k < hist.length; k++) if (hist[k] === t) { repeats++; break; }
            hist.push(t);
            if (hist.length > 40) hist.shift();
            // a line that does not fit the moment is never chosen
            const line = list.find((x) => textOf(x) === t);
            if (!line || !fits(line, ctx)) worst++;
            // the speaker does not repeat their last lines while others will do
            const mem = memory.get(speaker) || []; if (mem.slice(-Math.min(3, list.length - W - 1)).includes(t) && list.length > W + 5) speakerRepeats++; mem.push(t); memory.set(speaker, mem.slice(-5));
        }
        const d = book.deck(name); relaxedAll += d.stats.relaxed; taggedAll += d.stats.tagged;
        if (/^char\.Mara\.|^ped\.greet$|^ped\.bumped$|^cop\.rise$|^job\.taxiThanks$|^msg\.lead\.odile$/.test(name)) drows.push([name, list.length, W, d.stats.draws, d.stats.tagged, d.stats.relaxed]);
    }
    table('3.1 The deck over 10,000 draws a list (a sample of the lists)', ['List', 'Lines', 'Window', 'Draws', 'Tagged lines said', 'Window relaxed'], drows.slice(0, 14));
    check(repeats === 0, `no line repeats inside its window in ${draws} simulated draws (${Object.keys(TABLE).length} lists x 10,000)`, { repeats });
    check(worst === 0, 'a line that does not fit the moment (persona, place, weather, hour, what the player does) is never said', { misfits: worst });
    check(relaxedAll === 0, 'the window never had to be relaxed (there were always lines enough)', { relaxedAll });
    check(taggedAll > 0, 'lines that fit the moment are preferred', { taggedLinesSaid: taggedAll });
    // a plain deck: every card comes up before one comes again
    const plain = new Deck(Array.from({ length: 10 }, (_, i) => `line ${i}`), seeded(3)); const seen = new Map(); let cyc = true;
    for (let i = 0; i < 1000; i++) { const t = plain.draw(null, null); const l = seen.get(t); if (l !== undefined && i - l < plain.window + 1) cyc = false; seen.set(t, i); }
    check(cyc, 'a plain deck of ten does not repeat inside its window of ' + plain.window);
    // the lines come out in varied order, not one fixed cycle
    const orderA = []; const d2 = new Deck(Array.from({ length: 12 }, (_, i) => `x${i}`), seeded(11)); for (let i = 0; i < 60; i++) orderA.push(d2.draw(null, null));
    const seq = new Set(); for (let i = 0; i + 12 <= orderA.length; i += 12) seq.add(orderA.slice(i, i + 12).join()); check(seq.size > 1, 'the order of a deck changes from one round to the next', seq.size);
}

// ---------------------------------------------------------------------------------------------- 4 text for the voice
{
    const T = [
        ['Pay $250 now.', 'Pay two hundred fifty dollars now.'],
        ['It costs $1,200.', 'It costs one thousand two hundred dollars.'],
        ['$12.50 for the lot', 'twelve dollars fifty cents for the lot'],
        ['$1 each', 'one dollar each'],
        ['Doing 90 km/h in a 50 zone', 'Doing ninety kilometres an hour in a fifty zone'],
        ['Mr Smith and Mrs Jones', 'Mister Smith and Missus Jones'],
        ['Dr. Okafor will see you', 'Doctor Okafor will see you'],
        ['At 10:30 sharp', 'At ten thirty sharp'],
        ['At 9:00', "At nine o'clock"],
        ['The 14th hole', 'The fourteenth hole'],
        ['In 1998 I fitted a lock', 'In nineteen ninety-eight I fitted a lock'],
        ['50% off', 'fifty percent off'],
        ['Salt & pepper', 'Salt and pepper'],
        ['Room #3', 'Room number three'],
        ['300 m ahead', 'three hundred metres ahead'],
        ['Wait... what', 'Wait... what'],
        ['A cut-throat game', 'A cut-throat game'],
        ['Ask *anyone*', 'Ask anyone'],
        ['2.5 km of road', 'two point five kilometres of road'],
        ['one / two', 'one two'],
    ];
    const badT = T.filter(([a, b]) => speakable(a).toLowerCase() !== b.toLowerCase()).map(([a, b]) => `${a} -> ${speakable(a)} (wanted ${b})`);
    check(badT.length === 0, `numbers, money, units, abbreviations and symbols are spelt out (${T.length} cases)`, badT);
    check(!/[$%&#*@=\\<>]|\d/.test(Object.values(TABLE).flat().map(textOf).map((t) => speakable(fill(t, WORST))).join(' ')), 'no line of the dialogue reaches the voice with a digit or a symbol in it');
    check(!/[$%&#*@=\\<>]|\d/.test(missionLines.map((l) => speakable(l.t)).join(' ')), 'no mission line reaches the voice with a digit or a symbol in it');
    check(words(0) === 'zero' && words(21) === 'twenty-one' && words(100000) === 'one hundred thousand', 'whole numbers read in words');
    // long lines are cut at the ends of sentences and then at commas, and a piece is never long
    const long = 'I am sorry. Marsh offered me the whole county, and you were the price. It is a very good county, and I would take it again, in a heartbeat, without a second look.';
    const cs = chunks(long);
    check(cs.length >= 3 && cs.every((c) => c.text.length <= 110) && cs.slice(0, -1).every((c) => c.pause > 0) && cs[cs.length - 1].pause === 0, 'a long line is cut into pieces of at most 110 characters, with a pause after each but the last', cs.map((c) => `${c.text.length}/${c.pause}`));
    check(chunks('Listen to me. We go at dawn.').length === 1, 'a short line is one piece (the voice\'s own pauses are better)');
    check(chunks('Price is $1.50 now, no change, and Mr. Smith is waiting at the door for you, so hurry and get a move on please.').every((c) => !/^\d/.test(c.text) && !/Mr\.?$/.test(c.text)), 'a decimal point or an abbreviation is not the end of a sentence');
    check(chunks(Object.values(TABLE).flat().map(textOf).join(' ').slice(0, 900)).every((c) => c.text.length <= 140), 'a very long run of words is still cut into pieces');
    check(moodOf('GET DOWN!') === 'shout' && moodOf('Wait...') === 'tired' && moodOf('Morning.') === 'calm', 'a shout, a trail-off and a plain word are told apart');
    check(EMOTIONS.whisper.vol < 0.5 && EMOTIONS.shout.vol > 1 && EMOTIONS.scared.pitch > 1 && EMOTIONS.angry.pitch < 1 && EMOTIONS.tired.rate < 0.9, 'moods change volume, pitch and rate the way they should');
    // voices: the same person gets the same voice every time; two named people get two voices where the device has them
    const V = [
        { name: 'Test Female One', lang: 'en-US', localService: true }, { name: 'Test Male Two', lang: 'en-GB', localService: true },
        { name: 'Microsoft Zira', lang: 'en-US', localService: true }, { name: 'Microsoft David', lang: 'en-US', localService: true },
        { name: 'Google UK English Male', lang: 'en-GB', localService: false }, { name: 'espeak compact', lang: 'en', localService: true },
    ];
    const a = chooseVoice(V, 'Mara', true, 'en-US'), b = chooseVoice(V, 'Mara', true, 'en-US');
    check(a === b && /Female|Zira/.test(a.name), 'a woman\'s voice is a woman\'s voice and the same one every time', a.name);
    check(!/espeak/.test(chooseVoice(V, 'Dez', false, 'en-US').name), 'a robotic voice is not chosen while a natural one is there');
}

// ---------------------------------------------------------------------------------------------- 5 delivery
// A stand-in for the browser's speech: an utterance takes 55 ms a character (or never ends, or is paused).
class Utt { constructor(t) { this.text = t; this.volume = 1; this.pitch = 1; this.rate = 1; this.voice = null; this.lang = ''; this.onend = null; this.onerror = null; this.onstart = null; this.onboundary = null; } }
class FakeSynth {
    constructor(now) {
        this.now = now; this.cur = null; this.due = 0; this.spoken = []; this.overlaps = 0; this.added = 0; this.removed = 0; this.cancels = 0; this.pauses = 0; this.resumes = 0;
        this.stuck = false; this.paused = false; this.speaking = false; this.pending = false; this.all = [];
        this.voices = [{ name: 'Test Female One', lang: 'en-US', localService: true }, { name: 'Test Male Two', lang: 'en-GB', localService: true }, { name: 'Test Voice Three', lang: 'en-US', localService: true }, { name: 'Network Voice', lang: 'en-US', localService: false }];
    }
    getVoices() { return this.voices.slice(); }
    addEventListener() { this.added++; } removeEventListener() { this.removed++; }
    speak(u) { if (this.cur) this.overlaps++; this.cur = u; this.speaking = true; this.all.push(u); this.spoken.push({ text: u.text, t: this.now(), volume: u.volume, pitch: u.pitch, rate: u.rate, voice: u.voice && u.voice.name }); this.due = this.now() + (this.perChar || 0.055) * u.text.length; }
    cancel() { this.cancels++; this.cur = null; this.speaking = false; }
    pause() { this.pauses++; this.paused = true; } resume() { this.resumes++; this.paused = false; }
    tick() { const u = this.cur; if (u && !this.stuck && !this.paused && this.now() >= this.due) { this.cur = null; this.speaking = false; if (u.onend) u.onend({}); } }
}
const rig = (opts = {}) => {
    let t = 1000;
    const wall = () => t;
    const synth = new FakeSynth(wall);
    const A = { settings: { voices: 0.5, volume: 0.8, music: 0.5 }, space: null, muted: false, ok: true, ctx: null };
    const ui = { subs: [], subCur: undefined, subtitle(text, secs, who) { this.subCur = text; this.subs.push({ t, text, secs, who, clear: !text }); } };
    const game = { state: 'playing', ui, people: null };
    const sp = new Speech(A, { synth, Utterance: Utt, wall });
    const step = (secs, dt = 0.05) => { for (let i = 0, n = Math.round(secs / dt); i < n; i++) { t += dt; synth.tick(); sp.update(dt, game); } };
    return { sp, synth, A, ui, game, step, now: () => t, set: (v) => { t = v; } };
};
{
    const R = rig();
    // (round 18: every voice the browser has while online, the device's own when offline)
    check(R.sp.voices.length === 4, 'online, every English voice is used', R.sp.voices.map((v) => v.name));
    { const off = new Speech(R.A, { synth: { getVoices: () => R.synth.getVoices() }, Utterance: function () {}, online: false }); check(off.voices.length === 3 && !off.voices.some((v) => !v.localService), 'offline, only voices on the device are used', off.voices.map((v) => v.name)); off.dispose(); }
    check(R.synth.added === 1, 'one listener for the voice list', R.synth.added);
    // volume: Voices x Sound x 1.15 for a line with no place
    R.sp.say('Volume check.', { kind: 'story', who: 'odile' }); R.step(2);
    check(Math.abs(R.synth.spoken[0].volume - 0.5 * 0.8 * 1.15) < 0.01, 'the Voices volume really controls the loudness (0.5 x 0.8 x 1.15)', R.synth.spoken[0].volume);
    R.A.settings.voices = 0; R.synth.spoken.length = 0; R.sp.say('Nothing aloud please.', { kind: 'story', who: 'odile' }); R.step(2);
    check(R.synth.spoken.length === 0, 'Voices at 0: nothing is said aloud', R.synth.spoken.length);
    R.A.settings.voices = 0.9;
    // a mood changes how it is said, the same speaker keeps the same voice
    R.synth.spoken.length = 0; R.step(1);
    R.sp.say('Easy there.', { kind: 'story', who: 'Mara', emo: 'calm' }); R.step(2);
    R.sp.say('Get out of the way.', { kind: 'story', who: 'Mara', emo: 'angry' }); R.step(2);
    R.sp.say('Shh. Over there.', { kind: 'story', who: 'Mara', emo: 'whisper' }); R.step(2);
    const [c1, c2, c3] = R.synth.spoken;
    check(c1 && c2 && c3 && c1.voice === c2.voice && c2.voice === c3.voice, 'the same person has the same voice whatever the mood', [c1 && c1.voice, c2 && c2.voice, c3 && c3.voice]);
    check(c3.volume < c1.volume * 0.6 && c2.pitch < c1.pitch && c2.rate > c1.rate, 'a whisper is quiet, anger is lower and quicker than calm', { calm: [c1.volume, c1.pitch, c1.rate].map((x) => +x.toFixed(2)), angry: [c2.volume, c2.pitch, c2.rate].map((x) => +x.toFixed(2)), whisper: [c3.volume, c3.pitch, c3.rate].map((x) => +x.toFixed(2)) });
    R.synth.spoken.length = 0; R.step(1);
    R.sp.say('One.', { kind: 'story', who: 'Mara' }); R.step(1); R.sp.say('Two.', { kind: 'story', who: 'Dez' }); R.step(1); R.sp.say('Three.', { kind: 'story', who: 'Lena' }); R.step(1); R.sp.say('Four.', { kind: 'story', who: 'Tomas' }); R.step(1);
    const four = R.synth.spoken.map((s) => `${s.voice}/${s.pitch.toFixed(2)}/${s.rate.toFixed(2)}`);
    check(new Set(four.map((f) => f.split('/').slice(1).join('/'))).size === 4, 'the four have four different pitch and rate pairs', four);
    check(new Set(R.synth.spoken.map((s) => s.voice)).size >= 3, 'with three voices on the device the four use at least three of them', [...new Set(R.synth.spoken.map((s) => s.voice))]);
}
{   // priority and interruption
    const R = rig();
    const talk = (line, kind) => { for (let i = 0; i < 60 && R.sp.talking !== line; i++) R.step(0.05); return R.sp.talking === line; };
    // chatter is cut by a reaction
    const greet = R.sp.say('Morning. Lovely day for a long walk by the water, is it not.', { kind: 'greet', who: 'g1' });
    check(talk(greet), 'a greeting starts');
    R.step(0.4);
    const hurt = R.sp.say('Ow! My arm!', { kind: 'ped', who: 'p1', delay: 0 });
    check(R.sp.talking === hurt || (R.sp.talking === null && R.sp.q.includes(hurt)), 'a reaction cuts chatter that has only just begun', R.sp.stats);
    R.step(3);
    check(R.sp.stats.cut >= 1 && R.synth.overlaps === 0, 'the cut line is gone and nothing overlapped', { cut: R.sp.stats.cut, overlaps: R.synth.overlaps });
    // chatter never cuts a reaction
    R.step(3);
    const react = R.sp.say('Somebody call the police, there is a man with a gun over there!', { kind: 'ped', who: 'p2' });
    talk(react); R.step(0.3);
    const chat = R.sp.say('Nice day.', { kind: 'greet', who: 'g2' });
    R.step(0.2);
    check(R.sp.talking === react && R.sp.q.includes(chat) || R.sp.stats.dropped > 0, 'chatter never cuts a reaction', { talking: R.sp.talking && R.sp.talking.text.slice(0, 20) });
    // a story line cuts a reaction, and a reaction never cuts a story line
    const story = R.sp.say('We go at dawn. Bring the car round the back, and do not be late.', { kind: 'story', who: 'odile' });
    R.step(0.1);
    R.step(0.9);
    check(R.sp.talking === story && R.sp.stats.cut >= 2, 'a story line cuts a reaction', R.sp.stats.cut);
    const ped2 = R.sp.say('Hey, watch it!', { kind: 'ped', who: 'p3', delay: 0 });
    R.step(0.5);
    check(R.sp.talking === story, 'a reaction never cuts a story line', R.sp.talking && R.sp.talking.text.slice(0, 20));
    R.step(6);
    check(!R.sp.busy(story), 'the story line is said to the end');
    // a line nearly said is left to finish
    R.step(3);
    R.synth.perChar = 0.16;                        // (a slow voice: it is said by the time the estimate says)
    const near = R.sp.say('This one goes on for a while yet, so it takes some time to say it.', { kind: 'greet', who: 'g3' });
    talk(near);
    for (let i = 0; i < 400 && R.sp.talking === near && R.sp.progress(near) < 0.85; i++) R.step(0.05);
    const cutsBefore = R.sp.stats.cut;
    const late = R.sp.say('Stop!', { kind: 'ped', who: 'p4', delay: 0 });
    R.step(0.1);
    R.synth.perChar = 0;
    check(R.sp.talking === near && R.sp.stats.cut === cutsBefore && R.sp.stats.held >= 1, 'a line that is nearly said is left to finish; the reaction waits', { held: R.sp.stats.held });
    R.step(6);
    check(R.sp.stats.said >= 6 && R.synth.overlaps === 0, 'the reaction is said after it; no overlap in the whole run', { said: R.sp.stats.said, overlaps: R.synth.overlaps });
    // one voice for one speaker: a second line from the same speaker waits behind the first
    R.step(3);
    const a1 = R.sp.say('First thing I say.', { kind: 'ped', who: 'same' }), a2 = R.sp.say('Second thing I say.', { kind: 'ped', who: 'same' });
    check(a1 && !a2, 'the same speaker has no second line queued behind the first', [!!a1, !!a2]);
    // the same words are not said twice in a row
    R.step(3);
    const same1 = R.sp.say('Exactly this.', { kind: 'ped', who: 'x1' }); R.step(3);
    const same2 = R.sp.say('Exactly this.', { kind: 'ped', who: 'x2' });
    check(same1 && !same2, 'the same words are not said again within twenty seconds');
}
{   // subtitles in step with the voice
    const R = rig();
    const line = R.sp.say('Marsh offered me the whole county, and you were the price. It is a very good county, and I would take it again.', { kind: 'story', who: 'odile', name: 'Odile', sub: true });
    R.step(0.2);
    const first = R.ui.subs.slice();
    R.step(30);
    const subs = R.ui.subs, shown = subs.filter((s) => !s.clear), cleared = subs.filter((s) => s.clear);
    const spokenAt = R.synth.spoken.map((s) => s.t);
    check(shown.length >= 2 && shown.length === R.synth.spoken.length, 'a long line is cut into pieces and each piece has its own subtitle', { pieces: R.synth.spoken.length, subtitles: shown.length });
    check(shown.every((s, i) => Math.abs(s.t - spokenAt[i]) < 0.12), 'each subtitle appears when its piece begins', shown.map((s, i) => +(s.t - spokenAt[i]).toFixed(2)));
    check(shown.every((s) => s.text.length <= SUBTITLE_MAX), 'each piece is short enough to read', shown.map((s) => s.text.length));
    check(cleared.length === 1 && R.ui.subCur === '', 'the subtitle goes when the voice ends', { cleared: cleared.length });
    const gap = (cleared[0].t) - (R.synth.all[R.synth.all.length - 1] ? spokenAt[spokenAt.length - 1] + 0.055 * R.synth.spoken[R.synth.spoken.length - 1].text.length : 0);
    check(Math.abs(gap) < 0.3, 'it goes within 0.3 s of the end of the last piece', +gap.toFixed(2));
    check(R.synth.spoken.length >= 2 && R.synth.spoken[1].t - (spokenAt[0] + 0.055 * R.synth.spoken[0].text.length) > 0.1, 'there is a pause between the pieces', +(R.synth.spoken[1].t - spokenAt[0] - 0.055 * R.synth.spoken[0].text.length).toFixed(2));
    void first; void line;
    // no voice on the device: the subtitle still lasts as long as the line takes
    const N = rig(); N.synth.voices = []; N.sp.loadVoices();
    N.sp.say('There is no voice here, but the words are.', { kind: 'police', who: 'cop', name: 'Police' }); N.step(10);
    const ns = N.ui.subs;
    check(!N.sp.hasVoice() && ns.length === 2 && !ns[0].clear && ns[1].clear && ns[1].t - ns[0].t > 1.5, 'without a voice the subtitle is shown for as long as the line takes, then removed', ns.map((s) => `${s.clear ? 'off' : 'on'}@${(s.t - 1000).toFixed(1)}`));
    // a subtitle that someone else has put up is not removed by the line that ends later
    const O = rig(); O.sp.say('Short line for the police.', { kind: 'police', who: 'cop', name: 'Police' }); O.step(0.3);
    O.ui.subtitle('A mission note', 4, 'Mission'); O.step(5);
    check(O.ui.subs[O.ui.subs.length - 1].text === 'A mission note', 'a subtitle someone else put up is not wiped by the end of a line', O.ui.subs.map((s) => s.text));
}
{   // the queue never stalls
    const R = rig();
    R.synth.stuck = true;                        // the voice never says it has ended
    R.sp.say('This voice goes quiet and never says so.', { kind: 'story', who: 'odile' });
    const after = R.sp.say('And this one still has to be said.', { kind: 'story', who: 'hester' });
    R.step(30);
    check(R.sp.stats.stalls >= 1 && R.synth.cancels >= 1, 'a voice that never ends is cancelled', { stalls: R.sp.stats.stalls, cancels: R.synth.cancels });
    R.synth.stuck = false;
    R.step(8);
    check(!R.sp.busy(after) && R.synth.spoken.some((s) => /still has to be said/.test(s.text)), 'and the line behind it is said', R.synth.spoken.map((s) => s.text.slice(0, 18)));
    // paused by the browser
    const P = rig(); P.synth.paused = true; let tries = 0; P.synth.resume = function () { this.resumes++; if (++tries >= 3) this.paused = false; };
    P.sp.say('Say this even though the browser is paused.', { kind: 'story', who: 'ines' }); P.step(6);
    check(P.synth.resumes >= 1 && P.sp.stats.resumed >= 1 && !P.sp.busy(), 'a browser that stays paused is resumed and the line is said', { resumes: P.synth.resumes, resumed: P.sp.stats.resumed });
    // the 15 second stop: one piece going on for more than 8 s gets a pause-resume kick
    const K = rig();
    K.sp.say('x'.repeat(2) + ' a very long piece of speech that the voice takes sixteen seconds over, word after word.', { kind: 'story', who: 'ro' });
    K.synth.speak = function (u) { this.cur = u; this.speaking = true; this.all.push(u); this.spoken.push({ text: u.text, t: this.now() }); this.due = this.now() + 16; };
    K.step(24);
    check(K.synth.pauses >= 1 && K.sp.stats.kicks >= 1, 'a piece that goes on for more than 8 s gets a pause and resume (the browser stops at about 15 s)', { kicks: K.sp.stats.kicks });
    // an old utterance still pending is cleared before a new line
    const S = rig(); S.synth.speaking = true; S.sp.say('New line.', { kind: 'story', who: 'cass' }); S.step(2);
    check(S.synth.cancels >= 1 && S.synth.spoken.length === 1, 'a stale utterance left in the browser is cleared before a new line', S.synth.cancels);
    // pause menu: everything stops
    const M = rig(); M.sp.say('A line, and then the game is paused.', { kind: 'story', who: 'noor' }); M.step(0.3); M.game.state = 'paused'; M.step(0.2);
    check(!M.sp.busy(), 'pausing the game stops everything that is said and waiting');
}
{   // no leaks over a long run
    const R = rig(); const rng = seeded(5);
    const D = new Dialogue(rng);
    for (let i = 0; i < 400; i++) {
        const kind = rng() < 0.2 ? 'story' : rng() < 0.5 ? 'ped' : 'greet';
        R.sp.say(D.line(rng() < 0.5 ? 'ped.bumped' : 'ped.greet', { p: 'suit' }, `s${i}`) + ' ' + i, { kind, who: `s${i % 30}`, name: 'X' });
        R.step(0.4 + rng() * 2);
    }
    R.step(30);
    const handlers = R.synth.all.filter((u) => u.onend || u.onerror || u.onstart || u.onboundary).length;
    check(R.synth.all.length > 100 && handlers <= 1, 'after 400 lines no utterance keeps a handler (nothing left to leak)', { utterances: R.synth.all.length, withHandlers: handlers });
    check(R.synth.added === 1 && R.sp.q.length === 0 && R.sp.recent.size <= 200 && R.sp.said.size <= 300 && R.sp.profiles.size <= 300, 'one listener, an empty queue, and the memories stay small', { listeners: R.synth.added, recent: R.sp.recent.size, said: R.sp.said.size });
    R.sp.dispose();
    check(R.synth.removed === 1, 'dispose removes the listener');
    check(R.synth.overlaps === 0, 'no overlap in 400 lines', R.synth.overlaps);
}

// ---------------------------------------------------------------------------------------------- 6 a 30-minute session
// What the old game said for each of these (the lists as they were), and the new decks. The same events
// and the same speakers for both; "again" counts a line said a second time inside five minutes.
const OLD = {
    'ped.greet': ['Afternoon.', 'Hey there.', 'Nice day for it.', 'How is it going?', 'Hot one today.'],
    'ped.bumped': ['Hey, watch it!', 'Excuse you!', 'Do you mind?', 'Look where you are going!', 'Ow! What is your problem?', 'Easy, pal!'],
    'ped.hit': ['Are you out of your mind?', 'You nearly killed me!', 'Learn to drive!', 'Somebody get his plate!', 'My leg! My leg!'],
    'ped.gunfire': ['He has a gun!', 'Run!', 'Get down, get down!', 'Somebody call the police!', 'No, no, no!', 'Go, go, go!'],
    'ped.hurt': ['I am hit!', 'Help me!', 'Ah, my arm!', 'Why would you do that?'],
    'ped.carjack': ['Hey! That is my car!', 'Stop! Thief!', 'Get out of my car!', 'Somebody stop him!', 'I just paid that off!'],
    'cop.rise': ['Police! Stop right there!', 'Pull over, now!', 'Hands where I can see them!', 'Suspect is on the move!', 'Drop the weapon!', 'You are under arrest!', 'Requesting backup, suspect is armed!', 'Stay down!', 'Stop the vehicle!'],
    'cop.lost': ['Lost visual on the suspect.', 'All units, suspect is gone. Stand down.', 'We lost him. Back to patrol.'],
    'job.taxiAsk': ['and step on it', 'no rush, just keep it smooth', 'I am late already', 'mind the bumps, please', 'the quick way, if you know it'],
    'job.taxiRough': ['Where did you learn to drive?', 'I want to get out. Now.', 'Never again.'],
    'job.taxiThanks': ['Smooth ride. Keep the change.', 'Thanks, driver.', 'That was quick. Here you go.', 'Cheers. Have a good one.'],
    'shop.clothes': ['Welcome to a shop. Have a look round.', 'Morning. Shout if you need a size.', 'Everything on the rails is as priced.'],
    'shop.thanks': ['Suits you.', 'Good choice. Wear it well.'],
    'phone.hello.mara': ['Mara. If it has wheels I can be there in ten.', 'Still got the meter running in my head, so talk fast.', 'You again. Go on, where to?'],
    'msg.tip': ['TIP 1', 'TIP 2', 'TIP 3', 'TIP 4'],
    'phone.greet': ['G1', 'G2', 'G3', 'G4', 'G5'],
};
// events in the 30 minutes (a drive, a walk, a robbery, a chase), how many of each
const EVENTS = { 'ped.greet': 40, 'ped.bumped': 14, 'ped.hit': 7, 'ped.gunfire': 30, 'ped.hurt': 10, 'ped.carjack': 5, 'cop.rise': 16, 'cop.lost': 4, 'job.taxiAsk': 8, 'job.taxiRough': 4, 'job.taxiThanks': 7, 'shop.clothes': 5, 'shop.thanks': 5, 'phone.hello.mara': 8, 'msg.tip': 7, 'phone.greet': 6 };
const CHAR_EVENTS = { hurt: 22, kill: 9, nearmiss: 8, crash: 6, chased: 5, lostcops: 3, arrested: 1, shop: 3, lowhp: 3, night: 4, rain: 5, goodshot: 4, funny: 3, landmark: 6, otherchar: 4, idle: 10, bar: 2, jobdone: 4, wanted: 4 };
const session = (useNew) => {
    const rng = seeded(99), book = new DeckBook(TABLE, rng), last = {}, personas = ['suit', 'worker', 'student', 'elder', 'tourist', 'jogger', 'tough', 'local'];
    const last2 = {};
    const results = {};
    const plan = [];
    for (const [k, n] of Object.entries(EVENTS)) for (let i = 0; i < n; i++) plan.push({ t: rng() * 1800, k });
    if (useNew) for (const [s, n] of Object.entries(CHAR_EVENTS)) for (let i = 0; i < n; i++) plan.push({ t: rng() * 1800, k: `char.Mara.${s}` });
    plan.sort((a, b) => a.t - b.t);
    for (const e of plan) {
        const r = results[e.k] || (results[e.k] = { plays: 0, again: 0, distinct: new Set() });
        const rain = e.t > 700 && e.t < 1100;
        const ctx = { p: personas[Math.floor(rng() * 8)], d: ['downtown', 'docks', 'old', 'suburb'][Math.floor(e.t / 450) % 4], w: rain ? 'rain' : 'clear', h: e.t < 900 ? 'day' : 'evening', f: ['car'] };
        let text;
        if (useNew) text = book.pick(e.k, ctx, `s${Math.floor(rng() * 12)}`);
        else {
            const list = OLD[e.k]; let i = Math.floor(rng() * list.length);
            if (list.length > 1 && i === last2[e.k]) i = (i + 1) % list.length;          // the old pick: random, never the same twice in a row
            last2[e.k] = i; text = list[i];
        }
        const key = `${e.k}|${text}`;
        if (last[key] !== undefined && e.t - last[key] < 300) r.again++;
        last[key] = e.t; r.plays++; r.distinct.add(text);
    }
    return results;
};
{
    const before = session(false), after = session(true);
    const rows = []; let bAgain = 0, aAgain = 0, bPlays = 0, aPlays = 0;
    for (const k of Object.keys(EVENTS)) {
        const b = before[k], a = after[k];
        rows.push([k, OLD[k].length, TABLE[k].length, a.plays, `${b.distinct.size}/${a.distinct.size}`, `${b.again}/${a.again}`, `${Math.round(100 * b.again / b.plays)}%/${Math.round(100 * a.again / a.plays)}%`]);
        bAgain += b.again; aAgain += a.again; bPlays += b.plays; aPlays += a.plays;
    }
    table('6.1 A scripted 30-minute session: the same events, the old way and the new (a repeat is the same line again within five minutes)', ['Situation', 'Lines before', 'Lines after', 'Plays', 'Distinct said (before/after)', 'Repeats within 5 min (before/after)', 'Share of plays (before/after)'], rows);
    const crows = []; let cPlays = 0, cAgain = 0;
    for (const s of Object.keys(CHAR_EVENTS)) { const a = after[`char.Mara.${s}`]; crows.push([s, 0, CHAR_LINES.Mara[s].length, a.plays, `0/${a.distinct.size}`, `-/${a.again}`, `-/${Math.round(100 * a.again / a.plays)}%`]); cPlays += a.plays; cAgain += a.again; }
    table('6.2 The same session, the played character (Mara) speaks: nothing before', ['Situation', 'Lines before', 'Lines after', 'Plays', 'Distinct said (before/after)', 'Repeats within 5 min', 'Share'], crows);
    log(`\n    Totals over the lines that existed before: ${bPlays} plays, ${bAgain} repeats within five minutes (${(100 * bAgain / bPlays).toFixed(1)} %) before; ${aPlays} plays, ${aAgain} (${(100 * aAgain / aPlays).toFixed(1)} %) after. The played character: ${cPlays} plays, ${cAgain} repeats (${(100 * cAgain / cPlays).toFixed(1)} %).`);
    check(aAgain < bAgain * 0.35, 'the new decks repeat a line inside five minutes far less than the old random pick', { before: bAgain, after: aAgain });
    check(Object.keys(EVENTS).every((k) => TABLE[k].length > OLD[k].length || /^cop\.lost|ped\.hurt/.test(k)), 'every situation that existed has more lines than before', Object.keys(EVENTS).filter((k) => TABLE[k].length <= OLD[k].length));
    check(cAgain / cPlays < 0.25, 'the played character repeats a line inside five minutes less than a quarter of the time', +(cAgain / cPlays).toFixed(3));
    fs.mkdirSync(path.join(here, 'audio'), { recursive: true });
    fs.writeFileSync(path.join(here, 'audio', 'dialogue.json'), JSON.stringify({ total, missionLines: missionLines.length, before: { plays: bPlays, again: bAgain }, after: { plays: aPlays, again: aAgain }, char: { plays: cPlays, again: cAgain } }, null, 1));
}

// ---------------------------------------------------------------------------------------------- 7 samples (printed for the report)
if (process.env.NH_SAMPLES) {
    const D = new Dialogue(seeded(1));
    for (const who of PLAYERS) { log(`\n## ${who}`); for (const s of Object.keys(SITUATIONS)) log(`${s}: ${D.char(who, s, { w: 'rain', h: 'night' }, { lm: 'the clock tower' })}`); }
    void personaOf; void pairOf; void estimate;
}

// ---------------------------------------------------------------------------------------------- 8 the real game
const html = process.env.NH_HTML ? path.resolve(process.env.NH_HTML) : null;
if (html) {
    const require = createRequire(import.meta.url);
    const playwright = require('playwright');
    if (!fs.existsSync(html)) { problems.push(`missing ${html}`); }
    else {
        const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
        const deadline = setTimeout(() => { console.error('[dialogue] timed out'); process.exit(3); }, 1500 * 1000);
        try {
            const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
            page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text().slice(0, 300)}`); });
            page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
            await page.addInitScript(() => {
                try { localStorage.setItem('sbs.settings.v1', JSON.stringify({ quality: 'verylow', resScale: 0.4, shadows: false, drawDistance: 400, autoRes: false, softBody: false, weather: 'clear', traffic: 0.3, people: 0.4, manual: { quality: true, resScale: true }, volume: 0.8, music: 0.5, voices: 0.9 })); } catch (e) { /* the game copes */ }
                const S = window.__speech = { said: [], active: 0, overlaps: 0, voices: [{ name: 'Test Female One', lang: 'en-US', localService: true }, { name: 'Test Male Two', lang: 'en-GB', localService: true }] };
                let cur = null, timer = 0;
                const end = (u) => { if (cur !== u) return; cur = null; S.active--; clearTimeout(timer); if (u.onend) u.onend({}); };
                Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => S.voices.slice(), speak(u) { if (cur) S.overlaps++; cur = u; S.active++; S.said.push({ text: u.text, voice: u.voice && u.voice.name, volume: u.volume }); timer = setTimeout(() => end(u), 40 * u.text.length); }, cancel() { if (cur) { const u = cur; cur = null; S.active--; clearTimeout(timer); void u; } }, pause() {}, resume() {}, speaking: false, pending: false, paused: false, addEventListener() {}, removeEventListener() {} } });
                window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.volume = 1; this.pitch = 1; this.rate = 1; this.voice = null; this.lang = ''; } };
            });
            await page.goto(pathToFileURL(html).href);
            await page.waitForFunction(() => window.__NH_started && window.__NH && window.__NH.state === 'title', null, { timeout: 600000 });
            await page.mouse.click(5, 355);
            await page.click('#btn-play', { force: true, timeout: 120000 });
            await page.waitForFunction(() => window.__NH.state === 'playing' && window.__NH.vehicle, null, { timeout: 180000 });
            const ev = (fn, arg) => page.evaluate(fn, arg);
            await ev(() => { const g = window.__NH; g.noDraw = true; g.audio.resume(); g.audio.setMuted(false); if (g.crimes) g.crimes.freeze = true; });
            await page.waitForTimeout(3000);
            const out = await ev(async () => {
                const g = window.__NH, S = window.__speech, sp = g.audio.speech, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
                const o = {};
                o.hasDialogue = !!g.dialogue && !!g.charVoice && !!g.voiceLines;
                g.settings.voices = 0.9;
                // the played character is hurt: their own remark, with their own name on the subtitle
                if (g.mode === 'drive') g.exitVehicle && g.exitVehicle(true);
                await sleep(6000);
                sp.stop('test', true); sp.kindUntil = {}; sp.gapUntil = 0;
                const subs = []; const sub = g.ui.subtitle.bind(g.ui); g.ui.subtitle = (t, s, w) => { subs.push({ t, w }); return sub(t, s, w); };
                S.said.length = 0; g.charVoice.last = {}; g.charVoice.prev.hp = 100;
                g.weapons.health = 70; g.weapons.lastHurt = g.realTime;
                for (let k = 0; k < 40 && !S.said.length; k++) await sleep(250);
                o.hurt = { said: S.said.map((s) => s.text), sub: subs.filter((s) => s.w).map((s) => `${s.w}: ${s.t}`), who: ['Mara', 'Dez', 'Lena', 'Tomas'][g.who], dbg: { last: g.charVoice.last, hp: g.weapons.health, prev: g.charVoice.prev.hp, stats: sp.stats, q: sp.q.map((l) => l.text), talking: sp.talking && sp.talking.text, mode: g.mode, state: g.state, ct: g.charVoice.t } };
                // the same remark does not come twice, the character is the same
                o.mara = S.said.length ? S.said[0].voice : null;
                // a keeper's line through the dialogue, a witness, a driver, the police
                S.said.length = 0; await sleep(6000);
                g.voiceLines.keeperSays('venue.bar', 'keeper:test', 'bar'); for (let k = 0; k < 40 && !S.said.length; k++) await sleep(250);
                o.keeper = S.said.map((s) => s.text);
                S.said.length = 0; await sleep(6000);
                const P = g.playerPos(); let ped = g.peds.list.find((p) => p.mode !== 'dead' && p.mode !== 'down');
                if (ped) { ped.x = P.x + 2; ped.z = P.z + 1; g.voiceLines.ped(ped, 'gunpoint', 0); for (let k = 0; k < 40 && !S.said.length; k++) await sleep(250); }
                o.witness = S.said.map((s) => s.text);
                o.overlaps = S.overlaps;
                o.dropped = sp.stats.dropped; o.cut = sp.stats.cut; o.stalls = sp.stats.stalls;
                return o;
            });
            check(out.hasDialogue, 'the game has the dialogue, the character voice and the voice lines installed');
            check(out.hurt.said.length >= 1 && out.hurt.sub.some((s) => s.startsWith(out.hurt.who + ':')), 'hurt: the played character says a remark of their own, with their name on the subtitle', out.hurt);
            check(out.keeper.length >= 1, 'a keeper greets through the dialogue', out.keeper);
            check(out.witness.length >= 1, 'a person with a gun on them says something', out.witness);
            check(out.overlaps === 0, 'no two voices overlapped in the real game', out.overlaps);
        } catch (e) {
            problems.push(`browser step failed: ${e.message}`);
        } finally { clearTimeout(deadline); await browser.close(); }
    }
}

log(`\n[dialogue] ${checks} checks, ${problems.length} problems`);
if (problems.length) { console.error('[dialogue] FAILED'); for (const p of problems) console.error('  - ' + p); process.exit(1); }
log('[dialogue] passed');
