// The neural voices' voice table (round 22): which voice a speaker gets. Pure functions (the tests run them in node).
//
// The speech model has ten English voices (six women, four men; none is a real, named person: they are the model's
// own made voices). A speaker's voice is one of them, or a mix of two of the same sex (the model takes any point
// between two voices), said a little faster or slower and played a little higher or lower: about 80 voices of each
// sex and age that can be told apart, chosen by the speaker's key, so the same person has the same voice every time.
//   sex     a woman gets women's voices, a man men's
//   age     young, adult or elder (or 0..1 as the roster's body.age has it): the voice whose own age fits is far the
//           likeliest, an old speaker is slower and lower, a young one quicker and higher
//   city    each city draws on its own mix of the ten, and some of its people speak the city's way by rule
//           (audio/neuralvoice/front.js nvAccent): New York without its r's, Atlanta's "pin" for "pen" and -in' and
//           an unhurried pace, Los Angeles and Las Vegas "cot" for "caught"; Miami quick and bright
//   the four who are played in Miami have fixed voices, clearly apart; everyone else by their key.
// Street people share a small set of voices per city, sex and age (NV_STREET of them), so that a line one of them
// has said is already made when the next one with that voice says it (the cache, audio/neuralvoice/index.js).

import { hashStr } from '../speechtext.js';

//                    0          1         2         3       4        5        6       7          8      9
export const NV_VOICES = ['eleanor', 'martha', 'serena', 'iris', 'grace', 'edith', 'otis', 'vincent', 'max', 'danny'];
const NV_FEMALE = [true, true, true, true, true, true, false, false, false, false];
const NV_AGE = ['adult', 'elder', 'young', 'adult', 'young', 'elder', 'elder', 'adult', 'young', 'young'];
export const NV_STREET = 14;

// How much of each voice a city has (the order of NV_VOICES), the share of its people who speak the city's way,
// and the city's pace.
export const NV_CITY = {
    miami: { mix: [1, 0.6, 1.6, 1, 1.5, 0.7, 0.8, 0.9, 1.5, 1.6], accent: null, share: 0, speed: 1.04 },
    newyork: { mix: [1.5, 1.6, 0.7, 0.8, 0.8, 1.1, 1.4, 0.8, 1.6, 0.9], accent: 'ny', share: 0.4, speed: 1.06 },
    atlanta: { mix: [0.9, 1, 1, 0.8, 1.6, 1.5, 1.7, 1, 0.7, 1.4], accent: 'south', share: 0.6, speed: 0.93 },
    losangeles: { mix: [0.8, 0.6, 1.7, 1.5, 1.1, 0.6, 0.6, 1.5, 1, 1.7], accent: 'west', share: 0.55, speed: 1.0 },
    lasvegas: { mix: [1.1, 1.5, 0.9, 1.5, 0.8, 0.9, 1.1, 1.6, 1.4, 0.8], accent: 'west', share: 0.35, speed: 1.02 },
    houston: { mix: [1.0, 1.2, 1.1, 1.0, 1.3, 1.2, 1.5, 1.3, 1.0, 1.2], accent: 'south', share: 0.45, speed: 0.97 },
    // (round 30) Chicago quick and flat; San Francisco and Seattle the west's; New Orleans slow and southern
    chicago: { mix: [1.3, 1.3, 0.9, 1.0, 1.0, 1.2, 1.5, 1.2, 1.2, 1.0], accent: null, share: 0, speed: 1.05 },
    sanfrancisco: { mix: [0.9, 0.8, 1.5, 1.4, 1.2, 0.8, 0.8, 1.3, 1.1, 1.5], accent: 'west', share: 0.4, speed: 1.02 },
    neworleans: { mix: [1.0, 1.4, 1.0, 1.0, 1.4, 1.4, 1.6, 1.2, 0.9, 1.2], accent: 'south', share: 0.6, speed: 0.92 },
    seattle: { mix: [1.1, 0.9, 1.3, 1.5, 1.1, 0.8, 0.9, 1.3, 1.2, 1.3], accent: 'west', share: 0.35, speed: 0.99 },
};
// The four who are played in Miami: Mara bright and quick, Lena lower and measured, Dez deep and quick, Tomas mid
// and slow (as audio/speech.js CAST_TUNE has them for the present voices).
const NV_CAST = {
    mara: { a: 2, b: 4, w: 0.25, speed: 1.08, rate: 1.03 },
    lena: { a: 0, b: 3, w: 0.25, speed: 0.95, rate: 0.98 },
    dez: { a: 8, b: 6, w: 0.4, speed: 1.08, rate: 0.96 },
    tomas: { a: 7, b: 6, w: 0.25, speed: 0.9, rate: 1.0 },
    dispatch: { a: 3, b: 0, w: 0.25, speed: 1.06, rate: 1.0 },
    copa: { a: 6, b: 8, w: 0.4, speed: 1.04, rate: 0.98 },
    copb: { a: 7, b: 8, w: 0.4, speed: 1.0, rate: 0.97 },
};

export function nvAgeClass(age) {
    if (typeof age === 'number' && isFinite(age)) return age < 0.3 ? 'young' : age > 0.66 ? 'elder' : 'adult';
    return age === 'young' || age === 'child' ? 'young' : age === 'elder' ? 'elder' : 'adult';
}
const nvFit = (va, age) => (va === age ? 5 : va === 'adult' || age === 'adult' ? 1 : 0.12);
// one of the voices of a sex, by weight, from a number 0..1
function nvDraw(r, female, age, mix, not) {
    let total = 0;
    for (let i = 0; i < 10; i++) if (NV_FEMALE[i] === female && i !== not) total += mix[i] * nvFit(NV_AGE[i], age);
    let x = r * total, last = -1;
    for (let i = 0; i < 10; i++) {
        if (NV_FEMALE[i] !== female || i === not) continue;
        last = i; x -= mix[i] * nvFit(NV_AGE[i], age);
        if (x <= 0) return i;
    }
    return last;
}

// The voice of a speaker: { id, a, b, w, speed, rate, accent, female, age, city }.
//   a, b, w   voice a mixed with voice b (w 0..0.4 of b)
//   speed     how fast the model says it (1 = as trained)       rate   how it is played (pitch: 1.03 = half a semitone up)
//   accent    'ny' | 'south' | 'west' | null                    id     the voice as a short text (the cache's key)
// key: the speaker's own key (a name, 'ped:123', 'drv7'); street: one of the shared street voices (townsfolk).
export function nvVoiceFor(key, female, age, city, street) {
    const lc = String(key).toLowerCase(), ac = nvAgeClass(age), C = NV_CITY[city] || NV_CITY.miami, fem = !!female;
    const cast = NV_CAST[lc];
    let v;
    if (cast && NV_FEMALE[cast.a] === fem) v = { a: cast.a, b: cast.b, w: cast.w, speed: cast.speed, rate: cast.rate, accent: null };
    else {
        // (street people: the key picks one of the city's shared voices of that sex and age; a named person: their own)
        const seed = street ? `${city}|${fem ? 'f' : 'm'}|${ac}|${hashStr(lc) % NV_STREET}` : `${city}|${lc}`;
        const h = hashStr(seed), h2 = hashStr(seed + '#2'), r = (x, k) => ((x >>> (k * 7)) & 127) / 127;
        const a = nvDraw(r(h, 0), fem, ac, C.mix, -1), b = nvDraw(r(h, 1), fem, ac, C.mix, a);
        const w = [0, 0.2, 0.4, 0.4][(h >>> 14) & 3];
        const speed = C.speed * [0.95, 1, 1.05][(h2 >>> 3) % 3] * (ac === 'elder' ? 0.93 : ac === 'young' ? 1.04 : 1);
        const rate = [0.965, 0.99, 1.01, 1.035][(h2 >>> 9) & 3] * (ac === 'elder' ? 0.985 : ac === 'young' ? 1.015 : 1);
        const accent = C.accent && r(h2, 2) < C.share * (ac === 'elder' ? 1.3 : ac === 'young' ? 0.8 : 1) ? C.accent : null;
        v = { a, b: w ? b : a, w, speed: Math.round(speed * 100) / 100, rate: Math.round(rate * 1000) / 1000, accent };
    }
    v.female = fem; v.age = ac; v.city = city;
    v.id = `${v.a}.${v.b}.${Math.round(v.w * 100)}.${Math.round(v.speed * 100)}.${v.accent || '-'}`;
    return v;
}
// (the tests, the report) a voice as words: "serena+grace 25%, speed 1.08, pitch +0.5 st, accent ny"
export function nvVoiceWords(v) {
    const st = 12 * Math.log2(v.rate);
    return `${NV_VOICES[v.a]}${v.w ? `+${NV_VOICES[v.b]} ${Math.round(v.w * 100)}%` : ''}, speed ${v.speed.toFixed(2)}, pitch ${st >= 0 ? '+' : ''}${st.toFixed(1)} st${v.accent ? `, ${v.accent}` : ''}`;
}
