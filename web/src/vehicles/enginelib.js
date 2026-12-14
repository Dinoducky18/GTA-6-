// Round 30 (garage): the preloaded requests. A library of pre-answered engine prompts, made at build time by
// web/tools/enginelib.mjs with the game's own parser and engineering model (no online calls), and the matcher
// that finds the closest ones to what a player typed: on any computer, the Mini edition too.
//
//   const lib = makeLibrary(data)            data: { v, vocab, canon: [[text, code, explanation]], entries: [[prompt, canonIndex]] }
//   lib.match(text, k = 3)                   -> [{ canon, code, explanation, score, prompt }] best first
//   understand(text, lib, ctx)               -> parsePrompt's result for the player's words, helped by the library:
//                                               typos and slang are corrected against the library's vocabulary;
//                                               a request the parser cannot read on its own (vague, slangy) is
//                                               answered from the closest library entry, and any numbers the
//                                               player gave (litres, hp, bar, rpm ...) are put back on top
//
// The matcher is an inverted index of words with IDF weights; an unknown word is mapped to the nearest word of
// the vocabulary by edit distance (at most 1 for short words, 2 for long ones), so "turbs", "supercharher" and
// "rotery" are read as what was meant.

import { parsePrompt } from './enginedesign.js';

// slang and shorthand the parser does not know, as the words it does
export const SLANG = {
    snail: 'turbo', snails: 'turbos', huffer: 'turbo', huffers: 'turbos', hairdryer: 'turbo', hairdryers: 'turbos', puffer: 'supercharger', puffers: 'superchargers', whine: 'supercharger',
    blower: 'supercharger', blowers: 'superchargers', tt: 'twin turbo', bt: 'biturbo', sc: 'supercharged', na: 'naturally aspirated', 'n/a': 'naturally aspirated', atmo: 'naturally aspirated',
    brap: 'rotary', brapp: 'rotary', wankel: 'rotary', rotory: 'rotary', rotery: 'rotary', rotar: 'rotor', rotors: 'rotors', ls: 'v8', coyote: 'v8', hemi: 'v8 hemi', 'big block': 'v8', 'small block': 'v8',
    boxer: 'flat', h6: 'flat 6', h4: 'flat 4', straight: 'inline', i4: 'inline 4', i6: 'inline 6', i5: 'inline 5', i3: 'inline 3', lump: 'engine', motor: 'engine', mill: 'engine', donk: 'engine', powerplant: 'engine',
    juice: 'nitrous', spray: 'nitrous', nos: 'nitrous', nawz: 'nitrous', gasoline: 'petrol', unleaded: 'petrol', petrol: 'petrol', ethanol: 'e85', corn: 'e85', alky: 'methanol', meth: 'methanol',
    horsies: 'hp', horses: 'hp', ponies: 'hp', bhp: 'hp', whp: 'hp', ps: 'hp',
    tesla: 'electric', ev: 'electric', volts: 'electric', sparky: 'electric', leccy: 'electric',
    brrr: 'fast', brr: 'fast', zoom: 'fast', zoomy: 'fast', rapid: 'fast', quick: 'fast', insane: 'fast', crazy: 'fast', mental: 'fast', bonkers: 'fast', silly: 'fast', stupid: 'fast', fastest: 'top speed',
    thrifty: 'economical', frugal: 'economical', cheap: 'economical', eco: 'economical', green: 'economical', sideways: 'drift', skid: 'drift', skids: 'drift', drifter: 'drift',
};
// words the parser reads (so that a misspelling of one is put right even if no clean request uses it)
const WORDS = ('turbo turbos turbocharged turbocharger supercharger superchargers supercharged twin screw roots centrifugal compound sequential intercooler naturally aspirated '
    + 'inline straight flat boxer radial rotary rotor rotors wankel cylinder cylinders single electric motor motors hybrid quad dual triple diesel petrol methanol alcohol ethanol e85 race fuel octane '
    + 'litre liter litres liters horsepower nitrous redline rev revs limit revving torquey economical efficient drift fast speed top acceleration quarter mile pushrod iron block billet air cooled battery').split(' ');
const STOP = new Set(['a', 'an', 'the', 'and', 'with', 'of', 'to', 'me', 'my', 'i', 'want', 'need', 'please', 'pls', 'plz', 'can', 'you', 'build', 'make', 'give', 'put', 'in', 'on', 'it', 'for', 'that', 'some', 'like', 'just', 'lol', 'bro', 'mate', 'yo', 'hey', 'an', 'engine', 'car', 'this', 'one', 'got', 'gimme', 'would', 'love', 'really', 'very', 'super-duper', 'u', 'ur', 'is', 'be', 'thing', 'something', 'lets', 'let', 'go', 'add', 'also', 'plus']);

export function normalise(text) {
    let s = ' ' + String(text || '').toLowerCase().replace(/[“”"'`]/g, '').replace(/[,;!?()]/g, ' ').replace(/(\d)k\b/g, '$1000').replace(/\s+/g, ' ') + ' ';
    s = s.replace(/(\w)-(\w)/g, '$1 $2');
    return s.trim();
}
export function tokens(text) { return normalise(text).split(' ').filter((t) => t && !STOP.has(t)); }

function edit(a, b, max) {
    // (Damerau-Levenshtein: a swap of two neighbouring letters counts as one mistake)
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let pp = null, prev = new Array(b.length + 1), cur = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
        cur[0] = i; let best = i;
        for (let j = 1; j <= b.length; j++) {
            let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (pp && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
            cur[j] = v; if (v < best) best = v;
        }
        if (best > max) return max + 1;
        const t = pp || new Array(b.length + 1); pp = prev; prev = cur; cur = t;
    }
    return prev[b.length];
}

export function makeLibrary(data) {
    const canon = data.canon || [], entries = data.entries || [];
    const vocab = new Set(data.vocab || []);
    const index = new Map();
    const df = new Map();
    entries.forEach((e, i) => {
        const seen = new Set(tokens(e[0]));
        for (const t of seen) { let l = index.get(t); if (!l) index.set(t, l = []); l.push(i); df.set(t, (df.get(t) || 0) + 1); }
    });
    // (the vocabulary is the clean requests' words and the parser's own, never the typed prompts': their typos would become words)
    for (const w of Object.values(SLANG)) for (const t of w.split(' ')) vocab.add(t);
    for (const t of WORDS) vocab.add(t);
    const N = Math.max(1, entries.length);
    const idf = (t) => Math.log(1 + N / (df.get(t) || N));
    const byLen = new Map();
    for (const v of vocab) { if (/^\d/.test(v)) continue; const L = v.length; let l = byLen.get(L); if (!l) byLen.set(L, l = []); l.push(v); }
    const fixCache = new Map();
    // a word as the vocabulary has it: itself, its slang meaning, or the nearest spelling
    function fix(t) {
        if (vocab.has(t) || /^\d/.test(t) || t.length < 3) return t;
        if (SLANG[t]) return SLANG[t];
        if (fixCache.has(t)) return fixCache.get(t);
        const max = t.length >= 7 ? 2 : 1;
        let best = t, bd = max + 1;
        for (let L = t.length - max; L <= t.length + max; L++) for (const v of byLen.get(L) || []) { const d = edit(t, v, max); if (d < bd) { bd = d; best = v; if (d === 1 && max === 1) break; } }
        if (fixCache.size > 5000) fixCache.clear();
        fixCache.set(t, best);
        return best;
    }
    function correct(text) {
        return normalise(text).split(' ').map((t) => (STOP.has(t) ? t : fix(t))).map((t) => SLANG[t] || t).join(' ');
    }
    function match(text, k = 3) {
        const q = [...new Set(tokens(correct(text)))];
        const score = new Map();
        for (const t of q) { const l = index.get(t); if (!l) continue; const w = idf(t); for (const i of l) score.set(i, (score.get(i) || 0) + w); }
        const qn = q.reduce((s, t) => s + (index.has(t) ? idf(t) : 0), 0) || 1;
        const best = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, k * 4);
        const out = [], used = new Set();
        for (const [i, s] of best) {
            const e = entries[i], c = canon[e[1]];
            if (!c || used.has(e[1])) continue;
            used.add(e[1]);
            const en = tokens(e[0]).reduce((x, t) => x + idf(t), 0) || 1;
            out.push({ canon: c[0], code: c[1], explanation: c[2], score: s / Math.sqrt(qn * en), prompt: e[0] });
            if (out.length >= k) break;
        }
        return out;
    }
    return { match, correct, size: entries.length, canonCount: canon.length };
}

// numbers and named counts the player gave, as phrases the parser reads (they win over the library's)
function numbers(text) {
    const s = ' ' + text + ' ', out = [];
    const re = /(\d+(?:\.\d+)?) ?(l|litre|liter|litres|liters|cc|ci|hp|kw|nm|bar|psi|rpm|kwh|lb ?ft|rotor|rotors|turbo|turbos|supercharger|superchargers|cylinder|cylinders|motor|motors|shot)\b/g;
    let m;
    while ((m = re.exec(s))) out.push(`${m[1]} ${m[2]}`);
    const lay = s.match(/\b([vwih] ?\d{1,2})\b/);
    if (lay) out.push(lay[1]);
    return out.join(' ');
}

// how close a match must be to be taken over the parser's own reading (web/tools/enginelib.mjs eval measured it)
export const MATCH_SURE = 0.85;

// The player's words, understood with the library's help.
export function understand(text, lib, ctx = {}) {
    const fixed = lib ? lib.correct(text) : String(text || '');
    const r = parsePrompt(fixed, ctx);
    r.corrected = fixed !== normalise(text) ? fixed : null;
    if (!lib) return r;
    const vague = !r.understood.length || r.understood.every((u) => u === 'a vague request') || r.notes.some((n) => /Nothing specific/.test(n));
    const best = lib.match(fixed, 1)[0];
    // a close match is the request the player meant (the library knows its wordings, slang and typos); a vague request
    // takes even a loose one; otherwise the parser's own reading stands
    if (!best || best.score < (vague ? 0.25 : MATCH_SURE)) return r;
    // (the player's own words first, the library's clean request after them: the parser takes the first of each thing it
    // finds, so what the player said wins and the request fills in what they left out)
    const r2 = parsePrompt(vague ? `${numbers(fixed)} ${best.canon}` : `${fixed} ${best.canon}`, ctx);
    r2.fromLibrary = best;
    r2.understood = [...r2.understood, `like "${best.canon}"`];
    if (best.explanation) r2.notes = [best.explanation, ...r2.notes.filter((n) => !/Nothing specific|No engine was named/.test(n))];
    return r2;
}
