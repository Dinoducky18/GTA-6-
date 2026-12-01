// What the speech does to a line before and while it is said (pure functions: no browser,
// no game; web/test/dialogue.mjs runs them in node).
//
//   speakable(text)         the line as a voice should read it: "$250" is "two hundred fifty
//                           dollars", "km/h" is "kilometres an hour", "Mr" is "Mister", "&" is "and"
//   chunks(text)            a long line cut into pieces a voice can say in one breath (at the
//                           ends of sentences, then at commas), each with the pause that follows
//   EMOTIONS, AGES          how a mood and an age change rate, pitch and volume
//   chooseVoice(...)        which of the device's voices a speaker gets
//   estimate(text, rate)    how long a line takes to say, in seconds

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ORD = { one: 'first', two: 'second', three: 'third', four: 'fourth', five: 'fifth', six: 'sixth', seven: 'seventh', eight: 'eighth', nine: 'ninth', ten: 'tenth', eleven: 'eleventh', twelve: 'twelfth', twenty: 'twentieth', thirty: 'thirtieth', forty: 'fortieth', fifty: 'fiftieth', sixty: 'sixtieth', seventy: 'seventieth', eighty: 'eightieth', ninety: 'ninetieth', hundred: 'hundredth', thousand: 'thousandth' };

// 0..999,999,999 as words ("two hundred fifty", "one thousand two hundred")
export function words(n) {
    n = Math.floor(Math.abs(n));
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + words(n % 100) : '');
    if (n < 1e6) return words(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + words(n % 1000) : '');
    if (n < 1e9) return words(Math.floor(n / 1e6)) + ' million' + (n % 1e6 ? ' ' + words(n % 1e6) : '');
    return String(n);
}
const ordinal = (n) => {
    const w = words(n), m = w.match(/^(.*?)([a-z]+)$/);
    const last = m ? m[2] : w;
    return m ? m[1] + (ORD[last] || last + 'th') : w;
};
// a year said the way people say it: 1998 "nineteen ninety-eight", 2004 "two thousand four"
const year = (n) => {
    if (n >= 2000 && n < 2010) return n === 2000 ? 'two thousand' : 'two thousand ' + words(n - 2000);
    const a = Math.floor(n / 100), b = n % 100;
    return words(a) + ' ' + (b === 0 ? 'hundred' : b < 10 ? 'oh-' + words(b) : words(b));
};

const ABBR = [
    [/\bkm\/h\b/gi, 'kilometres an hour'], [/\bmph\b/gi, 'miles an hour'], [/\bkph\b/gi, 'kilometres an hour'],
    [/\bMr\.?(?=\s)/g, 'Mister'], [/\bMrs\.?(?=\s)/g, 'Missus'], [/\bMs\.?(?=\s)/g, 'Miss'], [/\bDr\.?(?=\s)/g, 'Doctor'],
    [/\bSt\.(?=\s+[A-Z])/g, 'Saint'], [/\bvs\.?(?=\s)/gi, 'versus'], [/\betc\.?/gi, 'and so on'],
    [/\bOK\b/g, 'okay'], [/\bTV\b/g, 'T V'], [/\bID\b/g, 'I D'], [/\bATM\b/g, 'A T M'], [/\bER\b/g, 'E R'], [/\bDJ\b/g, 'D J'], [/\bGPS\b/g, 'G P S'], [/\bSUV\b/g, 'S U V'],
];
const UNITS = [[/(\d)\s?km\b/g, '$1 kilometres'], [/(\d)\s?kg\b/g, '$1 kilos'], [/(\d)\s?m\b(?!\w)/g, '$1 metres'], [/(\d)\s?cm\b/g, '$1 centimetres'], [/(\d)\s?s\b(?![a-z'])/g, '$1 seconds']];

// The line as it is said. Everything a voice would read badly is spelt out.
export function speakable(text) {
    let s = String(text);
    for (const [re, to] of ABBR) s = s.replace(re, to);
    // money: $250, $1,200, $12.50
    s = s.replace(/\$\s?(\d[\d,]*)(?:\.(\d{1,2}))?(?:\s?(k|m|million|thousand)\b)?/gi, (m, a, c, mag) => {
        const n = parseInt(a.replace(/,/g, ''), 10);
        const unit = mag ? { k: 'thousand', m: 'million', million: 'million', thousand: 'thousand' }[mag.toLowerCase()] : '';
        let out = words(n) + (unit ? ' ' + unit : '') + (n === 1 && !unit ? ' dollar' : ' dollars');
        if (c) out += ' ' + words(parseInt(c.padEnd(2, '0'), 10)) + ' cents';
        return out;
    });
    s = s.replace(/(\d)\s?%/g, '$1 percent');
    s = s.replace(/\b(\d{1,2}):(\d{2})\b/g, (m, h, mm) => words(+h) + (mm === '00' ? " o'clock" : +mm < 10 ? ' oh ' + words(+mm) : ' ' + words(+mm)));
    s = s.replace(/\b(\d+)(?:st|nd|rd|th)\b/g, (m, n) => ordinal(+n));
    for (const [re, to] of UNITS) s = s.replace(re, to);
    s = s.replace(/#\s?(\d+)/g, 'number $1');
    s = s.replace(/\b(\d+)\.(\d+)\b/g, (m, a, b) => words(+a) + ' point ' + b.split('').map((c) => ONES[+c]).join(' '));
    s = s.replace(/\b(1[1-9]\d\d|20\d\d)\b/g, (m) => year(+m));
    s = s.replace(/\b\d{1,3}(?:,\d{3})+\b/g, (m) => words(parseInt(m.replace(/,/g, ''), 10)));
    s = s.replace(/\b\d+\b/g, (m) => (m.length > 9 ? m.split('').map((c) => ONES[+c]).join(' ') : words(+m)));
    // symbols
    s = s.replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/=/g, ' equals ').replace(/@/g, ' at ');
    s = s.replace(/…|\.{3,}/g, '...').replace(/[—–]|\s-\s/g, ', ');
    s = s.replace(/\//g, ' ').replace(/[*_~^|\\<>[\]{}]/g, ' ').replace(/[“”"]/g, '').replace(/[‘’]/g, "'");
    return s.replace(/\s+/g, ' ').replace(/\s+([,.!?;:])/g, '$1').replace(/,\s*,/g, ',').trim();
}

// seconds of silence after a piece of a line, by how it ended
const PAUSE = { '.': 0.34, '!': 0.28, '?': 0.34, ';': 0.22, ':': 0.2, ',': 0.14, '...': 0.5 };
export const pauseAfter = (piece) => (/\.\.\.$/.test(piece) ? PAUSE['...'] : PAUSE[piece.slice(-1)] ?? 0.1);

// A line cut into pieces that a voice says in one go. A short line is one piece (the
// engine's own pauses are better than ours); a long one is cut at the ends of sentences,
// and a sentence that is still too long at its commas. Each piece: { text, pause }.
export function chunks(text, whole = 80, max = 110) {
    const t0 = String(text).trim();
    if (!t0) return [];
    if (t0.length <= whole) return [{ text: t0, pause: 0 }];
    // (the points of a number or an abbreviation are not the ends of sentences)
    const t = t0.replace(/(\d)\.(\d)/g, '$1\u0001$2').replace(/\b(Mr|Mrs|Ms|Dr|St|vs)\./g, '$1\u0002');
    const out = [];
    const sentences = t.match(/[^.!?]+(?:\.{3}|[.!?])+(?:\s+|$)|[^.!?]+$/g) || [t];
    for (const raw of sentences) {
        const s = raw.trim();
        if (!s) continue;
        if (s.length <= max) { out.push(s); continue; }
        // too long: at a comma, semicolon or colon near the middle, repeatedly
        let rest = s;
        while (rest.length > max) {
            let cut = -1;
            for (let i = Math.floor(rest.length * 0.35); i < rest.length - 8; i++) { if (/[,;:]/.test(rest[i]) && rest[i + 1] === ' ') { cut = i; if (i > rest.length * 0.5) break; } }
            if (cut < 0) { const sp = rest.lastIndexOf(' ', max); cut = sp > 20 ? sp : max; out.push(rest.slice(0, cut + 1).trim()); rest = rest.slice(cut + 1).trim(); continue; }
            out.push(rest.slice(0, cut + 1).trim());
            rest = rest.slice(cut + 1).trim();
        }
        if (rest) out.push(rest);
    }
    // a piece of two or three words joins the one before it
    const res = [];
    for (const p of out) {
        if (res.length && p.split(/\s+/).length <= 2 && res[res.length - 1].length + p.length < max) res[res.length - 1] += ' ' + p;
        else res.push(p);
    }
    return res.map((p, i) => { const q = p.replace(/\u0001/g, '.').replace(/\u0002/g, '.'); return { text: q, pause: i < res.length - 1 ? pauseAfter(q) : 0 }; });
}

// How long a line takes to say (seconds), a voice at this rate; a piece's pause counts
export function estimate(text, rate = 1) {
    const w = String(text).split(/\s+/).filter(Boolean).length;
    return 0.35 + w / (2.7 * Math.max(0.4, rate)) + (String(text).match(/[,.!?;:]/g) || []).length * 0.12;
}

// How a mood changes the voice: multipliers on rate, pitch and volume. (A speech
// synthesiser has no whisper or shout: a whisper is quiet, low and slow, a shout fast, high
// and loud. Which of these sounds right on a given device was not heard.)
export const EMOTIONS = {
    calm: { rate: 1, pitch: 1, vol: 1 },
    angry: { rate: 1.1, pitch: 0.93, vol: 1.12 },
    scared: { rate: 1.2, pitch: 1.18, vol: 1.05 },
    hurt: { rate: 0.95, pitch: 1.1, vol: 1 },
    joking: { rate: 1.03, pitch: 1.06, vol: 1 },
    whisper: { rate: 0.88, pitch: 0.9, vol: 0.4 },
    shout: { rate: 1.08, pitch: 1.05, vol: 1.3 },
    tired: { rate: 0.84, pitch: 0.93, vol: 0.85 },
    cold: { rate: 0.94, pitch: 0.92, vol: 0.95 },
};
// Speaker age: an old voice is slower and lower, a young one quicker and higher
export const AGES = { child: { rate: 1.1, pitch: 1.2 }, young: { rate: 1.06, pitch: 1.05 }, adult: { rate: 1, pitch: 1 }, elder: { rate: 0.88, pitch: 0.93 } };
// Speaker type: the radio is flat and quick, a cop is deep and clipped
export const TYPES = { radio: { rate: 1.06, pitch: 0.96 }, cop: { rate: 1.04, pitch: 0.9 }, keeper: { rate: 1, pitch: 1 }, person: { rate: 1, pitch: 1 } };

// Mood from the punctuation when none was given: "!" with capitals is a shout, "..." is slow
export function moodOf(text) {
    const t = String(text);
    if (/[A-Z]{3,}!?/.test(t.replace(/\b(OK|TV|ID|DJ|ATM)\b/g, ''))) return 'shout';
    if (/!{2,}/.test(t)) return 'shout';
    if (/\.\.\.$/.test(t)) return 'tired';
    return 'calm';
}

const FEMALE = /female|woman|zira|samantha|victoria|karen|moira|tessa|fiona|susan|hazel|libby|sonia|aria|jenny|catherine|serena|kate|allison|ava|joanna|salli|kimberly|amy|emma|natasha|clara|heera|linda|eva|helena|ellen|nicole|olivia|ruth|stephanie|zoe/i;
const MALE = /\bmale\b|\bman\b|david|mark|daniel|alex\b|fred|george|ryan|guy|james|thomas|oliver|arthur|aaron|rishi|lee\b|tom\b|matthew|brian|eric|christopher|ravi|richard|ralph|bruce|junior|liam|kevin|steffan|roger|davis/i;
export const isFemaleVoice = (v) => FEMALE.test(v.name) && !/\bmale\b/i.test(v.name.replace(/female/gi, ''));
export const isMaleVoice = (v) => MALE.test(v.name) && !/female/i.test(v.name);

// Which accent a cast member or character prefers (a preference: the device may have no such voice)
export const ACCENT = {
    mara: 'en-US', dez: 'en-US', lena: 'en-GB', tomas: 'en-GB', odile: 'en-GB', hester: 'en-GB', ines: 'en-AU', bram: 'en-GB', sunny: 'en-US', pell: 'en-AU', ro: 'en-IE', cass: 'en-US', gideon: 'en-GB', noor: 'en-GB', dispatch: 'en-US', cop: 'en-US',
};

const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export { hashStr };

// How well a voice suits a speaker: the right sex (by the name the device gives), the
// accent asked for, a natural-sounding kind, the device's default
export function scoreVoice(v, female, accent, age) {
    let s = 0;
    // (round 18) a child's or an old voice only for a speaker of that age
    const va = voiceAge(v);
    if (va !== 'adult') s += va === age ? 6 : -14;
    if (v.localService) s += 3;                     // (round 18: online voices are offered when the device is online; a local one is a little surer)
    if (female ? isFemaleVoice(v) : isMaleVoice(v)) s += 12;
    else if (female ? isMaleVoice(v) : isFemaleVoice(v)) s -= 8;
    if (accent && v.lang) { const a = v.lang.replace('_', '-'); if (a.toLowerCase() === accent.toLowerCase()) s += 5; else if (a.slice(0, 2).toLowerCase() === accent.slice(0, 2).toLowerCase()) s += 2; }
    if (/natural|neural|enhanced|premium|online/i.test(v.name)) s += 4;
    if (/espeak|compact|robot|novelty|bad news|bells|whisper|zarvox|trinoids|cellos|organ|bubbles|boing|deranged|hysterical/i.test(v.name)) s -= 12;
    if (v.default) s += 1;
    return s;
}

// A speaker's voice from the list. Named people (`used` given: a Map voice -> count) get the
// best scoring voice not yet taken by another named person while the device has enough.
// Anyone else (a townsperson, a driver, a fare) is spread over every voice of the right sex
// (and age, where the voice names say so), by the speaker's key, so that two townsfolk
// seldom share one and the same townsperson always has theirs (round 18: before, everyone of
// a sex got one of the top three or so).
export function chooseVoice(voices, key, female, accent, used, age) {
    if (!voices.length) return null;
    const scored = voices.map((v, i) => ({ v, s: scoreVoice(v, female, accent, age) - (used ? (used.get(v) || 0) * 14 : 0), i }));
    let top = -1e9;
    for (const o of scored) if (o.s > top) top = o.s;
    // named: the best few; townsfolk: every voice that is not the wrong sex or a novelty voice
    const band = used ? 3 : 14;
    const best = scored.filter((o) => o.s >= top - band).sort((a, b) => a.i - b.i);
    return best[hashStr(String(key)) % best.length].v;
}

// Round 18: what a voice's name says about the speaker's age (Edge's "Ana" is a girl's voice,
// some devices have "Junior", "Grandma", "Grandpa")
const CHILD = /child|kid|junior|\bana\b|girl|boy/i;
const ELDER = /grandma|grandpa|elder|\bold\b|fred\b|ralph/i;
export const voiceAge = (v) => (CHILD.test(v.name) ? 'child' : ELDER.test(v.name) ? 'elder' : 'adult');
