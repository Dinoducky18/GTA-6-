// The neural voices' text front end (round 22): a line of text to the phonemes the speech model reads.
// Pure functions: no browser, no game (web/test/neuralvoice.mjs runs them in node).
//
// The model (KittenTTS 2 Nano) was trained on the "misaki" phoneme alphabet for US English: IPA with one letter
// for each diphthong (A = "ay" in say, I = "eye", O = "oh", W = "ow" in now, Y = "oy"), ʤ ʧ for j and ch, T for
// the American flapped t in "water", ᵊ for the weak vowel of "little", ᵻ of "roses", and the stress marks ˈ ˌ
// written before the vowel they fall on. Nothing here uses eSpeak (GPL): the words come from a dictionary
// (web/vendor/voices/nv-lexicon.json: misaki's own US dictionaries and CMUdict, reduced to the game's words; all
// Apache-2.0 / BSD), with the same handful of rules misaki applies around it, written again here in JavaScript
// after misaki's en.py (Apache-2.0, https://github.com/hexgrad/misaki): "the" before a vowel, "to", "a", the
// plural, past and -ing endings of a known word, the stress of a capitalised or shouted word. A word the dictionary
// lacks (a name, mostly) is said by the letter-to-sound rules below, which were written for this game.
//
//   nvSetLexicon(words)               the dictionary: { word: phonemes }
//   nvPhonemes(text, accent)          "Hey, watch it!" -> "hˈA, wˈɑʧ ɪt!"   (text already made speakable: numbers spelt out)
//   nvTokens(phonemes, vocab)         -> the model's numbers for them (Int32Array), with its start and end marks
//   nvAccent(wordPhonemes, accent)    a city's way of speaking, by rule ('ny', 'south', 'west')
//   nvLetterToSound(word)             the rules for an unknown word

let NV_LEX = Object.create(null);
// The game's own names and words that no dictionary has (or has differently from how the game means them).
const NV_EXTRA = {
    sbs: 'ˌɛsbˌiˈɛs', dez: 'dˈɛz', mara: 'mˈɑɹə', lena: 'lˈinə', tomas: 'tOmˈɑs', odile: 'Odˈil', ines: 'inˈɛs', noor: 'nˈʊɹ', bram: 'bɹˈæm', pell: 'pˈɛl', hester: 'hˈɛstəɹ',
    gonna: 'ɡˈʌnə', gotta: 'ɡˈɑɾə', wanna: 'wˈɑnə', lemme: 'lˈɛmi', gimme: 'ɡˈɪmi', outta: 'ˈWɾə', kinda: 'kˈIndə', dunno: 'dənˈO', ya: 'jə', yo: 'jˈO', nah: 'nˈæ', huh: 'hˈʌ', hmm: 'həm', ugh: 'ˈʌɡ', whoa: 'wˈO', hey: 'hˈA',
};
export function nvSetLexicon(words) { NV_LEX = words || Object.create(null); }
export function nvHasLexicon() { for (const k in NV_LEX) return true; return false; }

const NV_VOWELS = 'AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ';
const NV_STRESS = 'ˈˌ';
const NV_TAUS = 'AIOWYiuæɑəɛɪɹʊʌ';
const nvIsVowel = (c) => NV_VOWELS.includes(c);
const nvHasVowel = (ps) => { for (const c of ps) if (NV_VOWELS.includes(c)) return true; return false; };

// (misaki's apply_stress) lift or lower the stress of a word: stress null = as the dictionary has it
function nvRestress(ps) {
    // each stress mark moves to just before the next vowel
    let out = '', carry = '';
    for (const c of ps) {
        if (NV_STRESS.includes(c)) { carry = c; continue; }
        if (carry && nvIsVowel(c)) { out += carry; carry = ''; }
        out += c;
    }
    return out;
}
export function nvStress(ps, stress) {
    if (stress === null || stress === undefined || !ps) return ps;
    const P = ps.includes('ˈ'), S = ps.includes('ˌ');
    if (stress < -1) return ps.replace(/[ˈˌ]/g, '');
    if (stress === -1 || ((stress === 0 || stress === -0.5) && P)) return ps.replace(/ˌ/g, '').replace(/ˈ/g, 'ˌ');
    if ((stress === 0 || stress === 0.5 || stress === 1) && !P && !S) return nvHasVowel(ps) ? nvRestress('ˌ' + ps) : ps;
    if (stress >= 1 && !P && S) return ps.replace(/ˌ/g, 'ˈ');
    if (stress > 1 && !P && !S) return nvHasVowel(ps) ? nvRestress('ˈ' + ps) : ps;
    return ps;
}

// ---- unknown words: letter-to-sound rules (written for this game; first match wins, left to right)
const NV_LTS = [
    // endings and clusters
    [/^tion/, 'ʃən'], [/^ssion/, 'ʃən'], [/^sion/, 'ʒən'], [/^cian$/, 'ʃən'], [/^ture$/, 'ʧəɹ'], [/^(c|t)ious$/, 'ʃəs'], [/^ous$/, 'əs'], [/^ough$/, 'O'], [/^ought/, 'ɔt'], [/^aught/, 'ɔt'], [/^eigh/, 'A'], [/^igh/, 'I'],
    [/^tch/, 'ʧ'], [/^ch/, 'ʧ'], [/^sch/, 'sk'], [/^sh/, 'ʃ'], [/^th/, 'θ'], [/^ph/, 'f'], [/^wh/, 'w'], [/^ck/, 'k'], [/^ng$/, 'ŋ'], [/^ng(?=[aeiou])/, 'ŋɡ'], [/^ng/, 'ŋ'], [/^nk/, 'ŋk'], [/^qu/, 'kw'], [/^dge/, 'ʤ'], [/^gh/, ''],
    [/^cc(?=[eiy])/, 'ks'], [/^sc(?=[eiy])/, 's'],
    // vowels before r
    [/^(air|are$)/, 'ɛɹ'], [/^(eer|ear$|ier$)/, 'ɪɹ'], [/^(oor|our$|ore$)/, 'ɔɹ'], [/^ar(?![aeiouy])/, 'ɑɹ'], [/^or(?![aeiouy])/, 'ɔɹ'], [/^(er|ir|ur)(?![aeiouy])/, 'ɜɹ'], [/^arr/, 'æɹ'], [/^err/, 'ɛɹ'], [/^orr/, 'ɔɹ'],
    // vowel pairs
    [/^ee/, 'i'], [/^ea/, 'i'], [/^oo/, 'u'], [/^ou/, 'W'], [/^ow$/, 'O'], [/^ow/, 'W'], [/^oa/, 'O'], [/^(oi|oy)/, 'Y'], [/^(ai|ay)/, 'A'], [/^(au|aw)/, 'ɔ'], [/^ie$/, 'i'], [/^ie/, 'i'], [/^ey$/, 'i'], [/^(ei|ey)/, 'A'], [/^(ue|ew)$/, 'u'], [/^eu/, 'ju'], [/^ia$/, 'iə'], [/^io/, 'iO'],
    // a vowel, a consonant, then a silent e at the end: the long vowel
    [/^a(?=[bcdfgklmnpstvz]e$)/, 'A'], [/^e(?=[bcdfgklmnpstvz]e$)/, 'i'], [/^i(?=[bcdfgklmnpstvz]e$)/, 'I'], [/^o(?=[bcdfgklmnpstvz]e$)/, 'O'], [/^u(?=[bcdfgklmnpstvz]e$)/, 'u'],
    [/^le$/, 'ᵊl'], [/^es$/, 'z'], [/^ed$/, 'd'], [/^e$/, ''], [/^a$/, 'ə'], [/^o$/, 'O'], [/^i$/, 'i'], [/^y$/, 'i'], [/^u$/, 'u'],
    [/^a/, 'æ'], [/^e/, 'ɛ'], [/^i/, 'ɪ'], [/^o/, 'ɑ'], [/^u/, 'ʌ'], [/^y(?=[aeiou])/, 'j'], [/^y/, 'ɪ'],
    // consonants (a doubled one is said once)
    [/^c(?=[eiy])/, 's'], [/^c+/, 'k'], [/^g(?=[eiy])/, 'ʤ'], [/^g+/, 'ɡ'], [/^j/, 'ʤ'], [/^x/, 'ks'], [/^r+/, 'ɹ'], [/^b+/, 'b'], [/^d+/, 'd'], [/^f+/, 'f'], [/^h/, 'h'], [/^k+/, 'k'], [/^l+/, 'l'], [/^m+/, 'm'], [/^n+/, 'n'],
    [/^p+/, 'p'], [/^s+/, 's'], [/^t+/, 't'], [/^v+/, 'v'], [/^w/, 'w'], [/^z+/, 'z'], [/^q/, 'k'],
];
const NV_LTS_HEAD = [[/^kn/, 'n'], [/^wr/, 'ɹ'], [/^ps/, 's'], [/^x/, 'z'], [/^gh/, 'ɡ'], [/^g(?=[ei])/, 'ɡ'], [/^y/, 'j'], [/^th(?=e|is|at|em|ey|ose|ese|an$|en$|us$)/, 'ð']];
export function nvLetterToSound(word) {
    const w = String(word).toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return '';
    let out = '', i = 0;
    for (const [re, ps] of NV_LTS_HEAD) { const m = re.exec(w); if (m) { out = ps; i = m[0].length; break; } }
    while (i < w.length) {
        const rest = w.slice(i);
        let hit = false;
        for (const [re, ps] of NV_LTS) {
            const m = re.exec(rest);
            if (!m) continue;
            // (an s between two vowels is a z)
            out += ps === 's' && rest[0] === 's' && m[0].length === 1 && i > 0 && 'aeiou'.includes(w[i - 1]) && 'aeiou'.includes(w[i + 1] || '') ? 'z' : ps;
            i += Math.max(1, m[0].length); hit = true; break;
        }
        if (!hit) i++;
    }
    // a short word with no long vowel in it ("my", "by", "fly"): its final y is "eye"
    if (/^[^aeiou]+y$/.test(w)) out = out.slice(0, -1) + 'I';
    // the unstressed -er at the end
    if (/ɜɹ$/.test(out) && out.replace(/[^AIOWYiuæɑɔəɛɜɪʊʌ]/g, '').length > 1) out = out.slice(0, -2) + 'əɹ';
    // the stress on the first vowel (a guess: most English names and nouns)
    return nvRestress('ˈ' + out);
}

// ---- one word
const nvCap = (w) => w[0].toUpperCase() + w.slice(1).toLowerCase();
function nvRaw(lw) { const e = NV_EXTRA[lw]; return e !== undefined ? e : NV_LEX[lw]; }
function nvKnown(w) {
    const lw = w.toLowerCase();
    return nvRaw(lw) !== undefined || (w.length === 1 && /[a-z]/i.test(w));
}
function nvLookup(w, stress) {
    let ps = w.length === 1 ? NV_LEX[w.toUpperCase()] : nvRaw(w.toLowerCase());
    if (ps === undefined) return null;
    return nvStress(ps, stress);
}
// a word spelt out, letter by letter ("LSPD")
function nvSpell(w) {
    let ps = '';
    for (const c of w) { const l = NV_LEX[c.toUpperCase()]; if (l === undefined) return null; ps += l; }
    ps = nvStress(ps, 0);
    const k = ps.lastIndexOf('ˌ');
    return k >= 0 ? ps.slice(0, k) + 'ˈ' + ps.slice(k + 1) : ps;
}
const nvS = (stem) => (!stem ? null : 'ptkfθ'.includes(stem.slice(-1)) ? stem + 's' : 'szʃʒʧʤ'.includes(stem.slice(-1)) ? stem + 'ᵻz' : stem + 'z');
function nvEd(stem) {
    if (!stem) return null;
    const l = stem.slice(-1);
    if ('pkfθʃsʧ'.includes(l)) return stem + 't';
    if (l === 'd') return stem + 'ᵻd';
    if (l !== 't') return stem + 'd';
    if (stem.length < 2) return stem + 'ɪd';
    if (NV_TAUS.includes(stem.slice(-2, -1))) return stem.slice(0, -1) + 'ɾᵻd';
    return stem + 'ᵻd';
}
function nvIng(stem) {
    if (!stem) return null;
    if (stem.length > 1 && stem.slice(-1) === 't' && NV_TAUS.includes(stem.slice(-2, -1))) return stem.slice(0, -1) + 'ɾɪŋ';
    return stem + 'ɪŋ';
}
// (misaki's Lexicon.get_word) ctx.vowel: does the next word begin with a vowel (null: nothing follows, or a pause)
function nvWord(word, stress, ctx) {
    const lw = word.toLowerCase();
    // the little words whose sound depends on what follows
    if (word === 'a') return 'ɐ';
    if (lw === 'an') return 'ɐn';
    if (word === 'I') return 'ˌI';
    if (lw === 'to' && word !== 'TO') return ctx.vowel === null ? 'tu' : ctx.vowel ? 'tʊ' : 'tə';
    if (lw === 'the' && word !== 'THE') return ctx.vowel === true ? 'ði' : 'ðə';
    if (word === 'am') return ctx.vowel === null ? 'ˈæm' : 'ɐm';
    if (nvKnown(word)) {
        // (a word in capitals that is no word is spelt out)
        return nvLookup(word, stress);
    }
    if (word.length > 1 && word === word.toUpperCase() && word.length <= 5 && !/[AEIOUY]/.test(word)) { const sp = nvSpell(word); if (sp) return sp; }
    if (/s'$/.test(lw) && nvKnown(lw.slice(0, -2) + "'s")) return nvLookup(lw.slice(0, -2) + "'s", stress);
    if (/'$/.test(lw) && nvKnown(lw.slice(0, -1))) return nvLookup(lw.slice(0, -1), stress);
    // a known word with an ending
    let stem = null;
    if (lw.length > 2 && /s$/.test(lw) && !/ss$/.test(lw) && nvKnown(lw.slice(0, -1))) stem = lw.slice(0, -1);
    else if ((/'s$/.test(lw) || (lw.length > 4 && /es$/.test(lw))) && nvKnown(lw.slice(0, -2))) stem = lw.slice(0, -2);
    else if (lw.length > 4 && /ies$/.test(lw) && nvKnown(lw.slice(0, -3) + 'y')) stem = lw.slice(0, -3) + 'y';
    if (stem) return nvS(nvLookup(stem, stress));
    if (/d$/.test(lw) && !/dd$/.test(lw) && lw.length > 2 && nvKnown(lw.slice(0, -1))) stem = lw.slice(0, -1);
    else if (/ed$/.test(lw) && !/eed$/.test(lw) && lw.length > 3 && nvKnown(lw.slice(0, -2))) stem = lw.slice(0, -2);
    if (stem) return nvEd(nvLookup(stem, stress));
    if (/ing$/.test(lw) && lw.length > 4 && nvKnown(lw.slice(0, -3))) stem = lw.slice(0, -3);
    else if (/ing$/.test(lw) && lw.length > 4 && nvKnown(lw.slice(0, -3) + 'e')) stem = lw.slice(0, -3) + 'e';
    else if (/([bcdgklmnprstvxz])\1ing$|cking$/.test(lw) && nvKnown(lw.slice(0, -4))) stem = lw.slice(0, -4);
    if (stem) return nvIng(nvLookup(stem, stress === null ? 0.5 : stress));
    // "goin'" is "going" with an n
    if (/in'$/.test(lw)) { const g = nvWord(lw.slice(0, -1) + 'g', stress, ctx); if (g && /ɪŋ$/.test(g)) return g.slice(0, -1) + 'n'; }
    // a word in two halves with a hyphen or an apostrophe the dictionary has apart
    return null;
}
export function nvWordPhonemes(word, ctx = { vowel: null }) {
    const w = String(word).replace(/[‘’]/g, "'").replace(/^'+|'+$/g, (m, o) => (o === 0 ? '' : m));
    if (!w) return '';
    const stress = w === w.toLowerCase() ? null : w === w.toUpperCase() ? 2 : 0.5;
    let ps = nvWord(w, stress, ctx);
    if (ps === null && w !== w.toLowerCase()) ps = nvWord(w.toLowerCase(), stress, ctx);
    if (ps === null) {
        const lw = w.toLowerCase();
        // an unknown name's "'s"
        if (/'s$/.test(lw) && lw.length > 3) return nvS(nvWordPhonemes(w.slice(0, -2), ctx));
        // two known words written as one ("keycard", "Brightwater"): the longest first half that leaves a known second
        if (/^[a-z]+$/.test(lw) && lw.length >= 6) {
            // (a half must be a word, not letters spelt out: "acc" in "accident" is no half)
            const half = (h) => { const ps = nvRaw(h); return ps !== undefined && ps.replace(/[ˈˌ]/g, '').length <= h.length + 1 ? nvWord(h, null, ctx) : null; };
            let best = 0, pa = null, pb = null;
            for (let k = lw.length - 3; k >= 3; k--) {
                if (Math.min(k, lw.length - k) <= Math.min(best, lw.length - best)) continue;
                const a = half(lw.slice(0, k)), b = a !== null ? half(lw.slice(k)) : null;
                if (a !== null && b !== null) { best = k; pa = a; pb = b; }
            }
            if (best) return nvStress(nvStress(pa, 2) + pb.replace(/ˈ/g, 'ˌ'), stress === 2 ? 2 : null);
        }
        // in pieces at an apostrophe ("y'know"), else by the rules
        const cut = w.indexOf("'");
        if (cut > 0 && cut < w.length - 1) { const a = nvWordPhonemes(w.slice(0, cut), ctx), b = nvWordPhonemes(w.slice(cut + 1), ctx); return a + b.replace(/ˈ/g, 'ˌ'); }
        ps = nvStress(nvLetterToSound(w), stress === 0.5 ? null : stress);
    }
    return ps;
}
// (the tests) was the word found in the dictionary (or made from a dictionary word), or said by rule?
export function nvIsKnownWord(word) { const w = String(word); return nvWord(w, null, { vowel: null }) !== null || nvWord(w.toLowerCase(), null, { vowel: null }) !== null; }

// ---- a city's way of speaking, by rule, on one word's phonemes (next: does a vowel follow in the line)
//   'ny'     New York, the older way: no r after a vowel unless a vowel follows ("car" as "cah", "here" as "hee-uh")
//   'south'  Atlanta and the South: "pen" as "pin" before n and m, -ing as -in', and a slower pace (the voice table)
//   'west'   Los Angeles, Las Vegas: "caught" as "cot"
export function nvAccent(ps, accent, nextVowel) {
    if (!accent || !ps) return ps;
    if (accent === 'ny') {
        let out = '';
        const s = ps;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (c !== 'ɹ' || i === 0) { out += c; continue; }
            const prev = s[i - 1];
            let k = i + 1;
            while (k < s.length && NV_STRESS.includes(s[k])) k++;
            const follows = k < s.length ? nvIsVowel(s[k]) : nextVowel === true;
            if (!nvIsVowel(prev) || follows || prev === 'ɜ') { out += c; continue; }
            // car -> cah, more -> maw; here, there, sure, fire, hour -> a small "uh" in place of the r; better -> bettuh
            if (prev === 'ɑ' || prev === 'ɔ' || prev === 'ə') continue;
            out += 'ə';
        }
        return out;
    }
    if (accent === 'south') {
        let out = ps.replace(/ɛ(?=[nm])/g, 'ɪ');
        if (/[^ˈˌ]ɪŋ$/.test(out) && out.length > 4) out = out.slice(0, -1) + 'n';
        return out;
    }
    if (accent === 'west') return ps.replace(/ɔ(?!ɹ)/g, 'ɑ');
    return ps;
}

// ---- a line
// Text (already speakable: audio/speechtext.js speakable()) to the model's phonemes. Words go right to left, so that
// "the" and "to" know what follows them; the punctuation stays where it is (the model reads it as pauses and tone).
const NV_PUNCT = ';:,.!?—…';
export function nvPhonemes(text, accent) {
    const s = String(text).replace(/\.{3,}/g, '…').replace(/[“”"()[\]]/g, ' ').replace(/\s-\s|--/g, ' — ').replace(/-/g, ' ');
    const parts = s.match(/[A-Za-z]+(?:['’][A-Za-z]+)*['’]?|[;:,.!?—…]+|\s+/g) || [];
    const out = new Array(parts.length);
    const ctx = { vowel: null };
    for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        if (/^\s+$/.test(p)) { out[i] = ' '; continue; }
        if (NV_PUNCT.includes(p[0])) { out[i] = p.length > 1 && p[0] === '.' ? '.' : p[0] + (p.length > 1 && p[1] !== p[0] && '!?'.includes(p[1]) ? p[1] : ''); ctx.vowel = null; continue; }
        const next = ctx.vowel;
        let ps = nvWordPhonemes(p, ctx);
        if (accent) ps = nvAccent(ps, accent, next);
        out[i] = ps;
        for (const c of ps) { if (NV_STRESS.includes(c)) continue; ctx.vowel = nvIsVowel(c); break; }
    }
    // (as misaki ends: the flapped t is written T)
    return out.join('').replace(/ɾ/g, 'T').replace(/ʔ/g, 't').replace(/\s+/g, ' ').replace(/ ([;:,.!?…])/g, '$1').trim();
}

// The model's numbers for a phoneme string: [0] + symbols + [end] + [0]. Symbols it has no row for are left out.
export function nvTokens(ps, vocab, endToken = 10) {
    const ids = [0];
    for (const c of ps) { const id = vocab[c]; if (id !== undefined) ids.push(id); }
    ids.push(endToken, 0);
    return Int32Array.from(ids);
}
