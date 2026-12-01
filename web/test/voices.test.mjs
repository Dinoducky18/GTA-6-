// Round 18: every speaker has a stable voice of their own (audio/speech.js, speechtext.js).
// Plain node, no browser: the browser's voices are stand-ins. Checked with 1, 2, 3 and 24 voices:
//   - the four main characters get four different voice + pitch + rate signatures, and any two
//     of them that share a device voice are at least 0.15 apart in pitch or 0.1 in rate
//   - the same speaker gets the same signature again (and after the voice list arrives again)
//   - 200 townsfolk get many different signatures (with one voice: by pitch and rate alone)
//   - with many voices, the townsfolk are spread over the voices, women over the women's voices
//   - an old townsperson prefers an old voice where the names say so
//   node web/test/voices.test.mjs
import { Speech, voiceKey } from '../src/audio/speech.js';

const V = (name, lang = 'en-US', local = true) => ({ name, lang, localService: local, default: false, voiceURI: name });
const SETS = {
    one: [V('Microsoft David - English (United States)')],
    two: [V('Microsoft David - English (United States)'), V('Microsoft Zira - English (United States)')],
    three: [V('Microsoft David - English (United States)'), V('Microsoft Zira - English (United States)'), V('Microsoft Mark - English (United States)')],
    many: [
        ...['David', 'Mark', 'Zira', 'Hazel', 'George', 'Susan'].map((n) => V(`Microsoft ${n} - English`, n === 'Hazel' || n === 'George' || n === 'Susan' ? 'en-GB' : 'en-US')),
        ...['Aria', 'Jenny', 'Guy', 'Christopher', 'Eric', 'Michelle', 'Roger', 'Steffan', 'Ana', 'Libby', 'Ryan', 'Sonia', 'Natasha', 'William', 'Clara', 'Liam'].map((n) => V(`Microsoft ${n} Online (Natural) - English`, 'en-US', false)),
        V('Google UK English Female', 'en-GB', false), V('Google UK English Male', 'en-GB', false),
    ],
};
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('  FAIL', msg); } };
const A = { settings: {}, ok: false };
for (const [name, list] of Object.entries(SETS)) {
    const synth = { getVoices: () => list, addEventListener() {}, removeEventListener() {} };
    const sp = new Speech(A, { synth, Utterance: function () {} });
    const main = [['Mara', true], ['Dez', false], ['Lena', true], ['Tomas', false]];
    const sig = main.map(([w, f]) => sp.profile(w, f));
    const sigs = new Set(main.map(([w, f]) => sp.signature(w, f)));
    check(sigs.size === 4, `${name}: the four main characters have ${sigs.size} different voices`);
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
        const a = sig[i], b = sig[j];
        if (a.voice === b.voice) check(Math.abs(a.pitch - b.pitch) >= 0.15 || Math.abs(a.rate - b.rate) >= 0.1, `${name}: ${main[i][0]} and ${main[j][0]} share a voice and sound alike`);
    }
    const before = sp.signature('Mara', true);
    sp.loadVoices();
    check(sp.signature('Mara', true) === before, `${name}: Mara's voice changed when the list came again`);
    // townsfolk
    const people = Array.from({ length: 200 }, (_, i) => ({ look: { female: i % 2 === 0, seed: (i * 0.618034) % 1 } }));
    const keys = people.map((p) => voiceKey(p));
    check(new Set(keys).size === 200, `${name}: townsfolk keys collide`);
    check(voiceKey(people[5]) === keys[5], `${name}: a townsperson's key changed`);
    const ts = new Set(people.map((p, i) => sp.signature(keys[i], p.look.female)));
    check(ts.size >= 150, `${name}: only ${ts.size} different townsfolk voices of 200`);
    check(sp.signature(keys[7], false) === sp.signature(keys[7], false), `${name}: the same townsperson sounds different`);
    const used = new Set(people.map((p, i) => sp.profile(keys[i], p.look.female).voice));
    const pitches = people.map((p, i) => sp.profile(keys[i], p.look.female).pitch);
    const men = pitches.filter((_, i) => i % 2 === 1);
    const spread = Math.max(...men) - Math.min(...men);
    if (name === 'many') {
        check(used.size >= 12, `${name}: townsfolk use only ${used.size} of ${list.length} voices`);
        const wrong = people.filter((p, i) => p.look.female && /David|Mark|George|Guy|Christopher|Eric|Roger|Steffan|Ryan|William|Liam|Male/.test(sp.profile(keys[i], true).voice.name)).length;
        check(wrong === 0, `${name}: ${wrong} women given a man's voice`);
        const old = sp.profile('elderly-one', false, 'elder');
        check(!/Ana\b/.test(old.voice.name), `${name}: an old man was given a child's voice`);
    }
    check(spread >= (list.length <= 2 ? 0.4 : 0.25), `${name}: men's pitch spread only ${spread.toFixed(2)}`);
    console.log(`${name} (${list.length} voices): main ${[...sigs].join(' / ')}; townsfolk ${ts.size} signatures over ${used.size} voices, men's pitch ${Math.min(...men).toFixed(2)}-${Math.max(...men).toFixed(2)}`);
}
if (fails) { console.log(`voices: ${fails} FAILED`); process.exit(1); }
console.log('voices: all passed');
