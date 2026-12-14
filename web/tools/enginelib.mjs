// Round 30 (garage): builds the preloaded requests of the engine designer (src/vehicles/enginelib.js) with the
// game's own parser and engineering model, from templates. No online calls.
//
//   node web/tools/enginelib.mjs build [--n 10000] [--core 1000] [--seed 30]
//        writes web/dist/SBS-Engine-Library.sbsengines (gzip JSON: the full library, for the Content and HD packs)
//        and web/src/data/enginelib_core.js (the core subset that every edition carries, Mini included)
//   node web/tools/enginelib.mjs eval [--n 10000] [--held 2000]
//        size per 10,000 entries, lookup time, and match quality on held-out prompts (another seed, other wordings
//        and typos): how often the design read from a messy prompt is the design of the clean request behind it,
//        by the parser alone and with the library
//
// An entry: a prompt as a player might type it (varied wording, typos, slang, vague and extreme requests) -> the
// clean request it means (its "canonical" text) -> that request's design as a share code -> a plain-language
// explanation. Many prompts share one canonical request (they are stored once).

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.dirname(TOOLS);
const ED = await import(pathToFileURL(path.join(WEB, 'src', 'vehicles', 'enginedesign.js')).href);
const LIB = await import(pathToFileURL(path.join(WEB, 'src', 'vehicles', 'enginelib.js')).href);
export const LIB_FILE = path.join(WEB, 'dist', 'SBS-Engine-Library.sbsengines');
const CORE_FILE = path.join(WEB, 'src', 'data', 'enginelib_core.js');

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// ------------------------------------------------------------------ what a request is made of
const LAYOUTS = [
    { canon: (n) => `v${n}`, n: [6, 8, 10, 12, 16], say: (n) => [`v${n}`, `v-${n}`, `V ${n}`, `vee ${n}`, `v${n} engine`] },
    { canon: (n) => `inline ${n}`, n: [3, 4, 5, 6], say: (n) => [`inline ${n}`, `i${n}`, `straight ${n}`, `inline-${n}`, `straight-${n}`, `${n} cylinder`] },
    { canon: (n) => `flat ${n}`, n: [4, 6, 8, 12], say: (n) => [`flat ${n}`, `boxer ${n}`, `flat-${n}`, `h${n}`, `${n} cylinder boxer`] },
    { canon: (n) => `${n} rotor`, n: [1, 2, 3, 4, 6, 8, 10, 12], say: (n) => [`${n} rotor`, `${n}-rotor`, `${n} rotor rotary`, `${n} rotor wankel`, `${['zero', 'single', 'twin', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n]} rotor`] },
    { canon: (n) => `w${n}`, n: [12, 16], say: (n) => [`w${n}`, `w-${n}`, `W ${n}`] },
    { canon: (n) => `radial ${n}`, n: [5, 7, 9], say: (n) => [`radial ${n}`, `${n} cylinder radial`, `radial engine ${n} cylinders`] },
];
const DISP = [1.0, 1.3, 1.5, 1.6, 2.0, 2.5, 3.0, 3.5, 3.8, 4.0, 4.4, 5.0, 5.7, 6.2, 6.4, 7.0, 8.0, 8.4];
const IND = [
    { canon: '', say: [''] }, { canon: '', say: [''] },
    { canon: 'turbo', say: ['turbo', 'turbocharged', 'with a turbo', 'single turbo', 'one turbo'] },
    { canon: 'twin turbo', say: ['twin turbo', 'twin-turbo', 'biturbo', '2 turbos', 'two turbos', 'twin turbocharged'] },
    { canon: '4 turbos', say: ['4 turbos', 'quad turbo', 'four turbos', 'quad-turbo'] },
    { canon: 'supercharged', say: ['supercharged', 'with a supercharger', 'blown', 'with a blower', 'one supercharger'] },
    { canon: 'twin screw supercharger', say: ['twin screw supercharger', 'twin-screw blower', 'screw supercharger'] },
    { canon: 'centrifugal supercharger', say: ['centrifugal supercharger', 'procharger', 'centrifugal blower'] },
    { canon: '2 superchargers and 4 turbos', say: ['2 superchargers and 4 turbos', 'two superchargers and four turbos', '4 turbos and 2 superchargers', 'quad turbo twin supercharged'] },
    { canon: 'twin turbo and supercharged', say: ['twincharged', 'twin turbo and supercharged', 'supercharger and twin turbos', 'compound'] },
    { canon: 'naturally aspirated', say: ['naturally aspirated', 'NA', 'no turbo', 'atmo'] },
];
const FUEL = [{ canon: '', say: [''] }, { canon: '', say: [''] }, { canon: '', say: [''] }, { canon: 'e85', say: ['e85', 'on ethanol', 'flex fuel e85'] }, { canon: 'diesel', say: ['diesel', 'tdi diesel', 'oil burner diesel'] }, { canon: 'methanol', say: ['methanol', 'on alcohol', 'methanol fuel'] }, { canon: 'race fuel', say: ['race fuel', 'on race gas', 'high octane'] }];
const HP = [0, 0, 0, 150, 250, 300, 400, 500, 600, 700, 800, 1000, 1200, 1500, 2000, 3000];
const EXTRA = [{ canon: '', say: [''] }, { canon: '', say: [''] }, { canon: '', say: [''] }, { canon: 'with nitrous', say: ['with nitrous', 'with nos', 'and a 100 shot of nitrous', 'with some spray'] }, { canon: 'redline 9000', say: ['redline 9000', 'revs to 9000', '9k rpm', 'rev limit 9000'] }, { canon: 'high revving', say: ['high revving', 'screamer', 'rev happy'] }, { canon: 'torquey', say: ['torquey', 'lots of low end', 'grunt for towing'] }];
const VAGUE = [
    ['make it fast', ['make it fast', 'make it go brrr', 'fast af', 'something stupid fast', 'i need speed', 'zoom zoom', 'make it quick', 'insane power pls']],
    ['economical little engine', ['something cheap to run', 'economical', 'good mpg please', 'frugal little engine', 'eco engine', 'i want to save fuel']],
    ['drift engine torquey v8', ['drift build', 'something for drifting', 'make it go sideways', 'drift car engine', 'skid machine']],
    ['top speed engine twin turbo v12', ['top speed king', 'fastest possible', 'land speed record engine', 'i want max top speed']],
    ['drag race engine 1500 hp twin turbo v8', ['drag monster', 'quarter mile beast', 'drag racing engine', 'launch it hard']],
    ['electric dual motor', ['electric', 'ev please', 'make it electric', 'tesla style', 'battery powered', 'go green electric']],
    ['electric quad motor', ['quad motor electric', 'four electric motors', 'hypercar electric 4 motors', 'rimac style quad motor']],
    ['hybrid v6 turbo', ['hybrid', 'hybrid turbo v6', 'petrol electric hybrid', 'f1 style hybrid']],
    ['twin turbo v8', ['', 'surprise me', 'whatever you think', 'idk you pick', 'something cool', 'make it sound good']],
];
const FILL = ['', '', '', 'build me a ', 'i want a ', 'can you make a ', 'give me a ', 'put a ', 'gimme a ', 'pls make ', 'i need a ', 'how about a ', 'yo build a ', 'make me an engine: ', 'design a '];
const TAIL = ['', '', '', '', ' please', ' pls', ' lol', ' in my car', ' for this car', ' bro', ' asap', ' thanks'];

// typos: a swap, a dropped letter, a doubled letter, a wrong neighbour key, shouting
const KEYS = 'qwertyuiopasdfghjklzxcvbnm';
function typo(s, r, rate) {
    return s.split(' ').map((w) => {
        if (w.length < 4 || r() > rate) return w;
        const i = 1 + Math.floor(r() * (w.length - 2)), k = r();
        if (k < 0.3) return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
        if (k < 0.55) return w.slice(0, i) + w.slice(i + 1);
        if (k < 0.75) return w.slice(0, i) + w[i] + w.slice(i);
        const j = KEYS.indexOf(w[i]); return w.slice(0, i) + (j >= 0 ? KEYS[(j + (r() < 0.5 ? 1 : KEYS.length - 1)) % KEYS.length] : w[i]) + w.slice(i + 1);
    }).join(' ');
}
const pick = (r, a) => a[Math.floor(r() * a.length)];

// one request: { canon (the clean text), say (as typed) }
function request(r, rate) {
    if (r() < 0.14) { const [c, says] = pick(r, VAGUE); return { canon: c, say: pick(r, says) }; }
    const L = pick(r, LAYOUTS), n = pick(r, L.n);
    const parts = [], said = [];
    const d = r() < 0.55 ? pick(r, DISP) : 0;
    if (d) { parts.push(`${d.toFixed(1)}`); said.push(pick(r, [`${d.toFixed(1)}`, `${d.toFixed(1)} litre`, `${d.toFixed(1)}l`, `${d.toFixed(1)} liter`])); }
    const ind = pick(r, IND), fu = pick(r, FUEL), hp = pick(r, HP), ex = pick(r, EXTRA);
    const lay = L.canon(n);
    // a word order players use: "twin turbo 6.2 v8", "6.2 v8 twin turbo", "v8 6.2 litre with twin turbos"
    const order = r();
    const c = [ind.canon, ...parts, lay, fu.canon, hp ? `${hp} hp` : '', ex.canon];
    const sIdx = IND.indexOf(ind), fIdx = FUEL.indexOf(fu), eIdx = EXTRA.indexOf(ex);
    const indS = pick(r, IND[sIdx].say), fuS = pick(r, FUEL[fIdx].say), exS = pick(r, EXTRA[eIdx].say), hpS = hp ? pick(r, [`${hp} hp`, `${hp}hp`, `${hp} horsepower`, `${hp} bhp`, `${hp} horses`]) : '';
    const layS = pick(r, L.say(n));
    const s = order < 0.4 ? [indS, ...said, layS, fuS, hpS, exS] : order < 0.75 ? [...said, layS, indS, fuS, hpS, exS] : [layS, ...said, fuS, indS ? `with ${indS.replace(/^with /, '')}` : '', hpS, exS];
    let say = (pick(r, FILL) + s.filter(Boolean).join(' ') + pick(r, TAIL)).replace(/\s+/g, ' ').trim();
    say = typo(say, r, rate);
    if (r() < 0.08) say = say.toUpperCase();
    return { canon: c.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(), say };
}

function explain(d) {
    const r = ED.computeEngine(d);
    const t = r.tradeoffs[0] ? ' ' + r.tradeoffs[0] : '';
    return `${r.name}: about ${r.hp} hp and ${r.nm} Nm, ${r.mass} kg, reliability ${r.reliability}/100.${t}`;
}

export function buildLibrary({ n = 100000, seed = 30, rate = 0.12 } = {}) {
    const r = rng(seed);
    const canonIdx = new Map(), canon = [], entries = [];
    let guard = 0;
    while (entries.length < n && guard++ < n * 3) {
        const q = request(r, rate);
        let ci = canonIdx.get(q.canon);
        if (ci === undefined) {
            const p = ED.parsePrompt(q.canon);
            ci = canon.length; canonIdx.set(q.canon, ci);
            canon.push([q.canon, ED.encodeDesign(p.design), explain(p.design)]);
        }
        entries.push([q.say, ci]);
    }
    const vocab = [...new Set(entries.flatMap((e) => LIB.tokens(canon[e[1]][0])))].sort();
    return { v: 1, made: 'web/tools/enginelib.mjs', n: entries.length, vocab, canon, entries };
}

// the core subset: the most common canonical requests first, a few prompts each
export function coreOf(lib, n = 1000) {
    const by = new Map();
    lib.entries.forEach((e) => { const l = by.get(e[1]); if (l) l.push(e); else by.set(e[1], [e]); });
    const order = [...by.entries()].sort((a, b) => b[1].length - a[1].length);
    const keep = new Map(), entries = [];
    for (let round = 0; entries.length < n && round < 6; round++) for (const [ci, l] of order) { if (entries.length >= n) break; if (!l[round]) continue; if (!keep.has(ci)) keep.set(ci, keep.size); entries.push([l[round][0], keep.get(ci)]); }
    const canon = [...keep.keys()].map((ci) => lib.canon[ci]);
    return { v: 1, n: entries.length, vocab: lib.vocab, canon, entries };
}

function same(a, b) {
    if (!a || !b) return false;
    if (a.layout !== b.layout || a.fuel !== b.fuel || (a.turbos | 0) !== (b.turbos | 0) || (a.blowers | 0) !== (b.blowers | 0)) return false;
    if (a.layout === 'electric') return a.motors === b.motors;
    return a.cyl === b.cyl && Math.abs(a.disp - b.disp) / b.disp < 0.1;
}

async function main() {
    const args = process.argv.slice(2), cmd = args[0] || 'build';
    const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? Number(args[i + 1]) : d; };
    const n = opt('n', 10000), coreN = opt('core', 1000), seed = opt('seed', 30);
    let t0 = performance.now();
    const lib = buildLibrary({ n, seed });
    const buildMs = performance.now() - t0;
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify(lib)), { level: 9 });
    if (cmd === 'build') {
        fs.mkdirSync(path.dirname(LIB_FILE), { recursive: true });
        fs.writeFileSync(LIB_FILE, gz);
        const core = coreOf(lib, coreN);
        fs.writeFileSync(CORE_FILE, `// Round 30: the engine designer's core library of pre-answered requests (${core.n} prompts, ${core.canon.length} requests),\n// made by web/tools/enginelib.mjs build. Do not edit by hand.\nexport const ENGINE_LIBRARY_CORE = ${JSON.stringify(core)};\n`);
        console.log(`library: ${lib.n} prompts, ${lib.canon.length} distinct requests, ${(gz.length / 1e6).toFixed(2)} MB gzip (${(gz.length / lib.n * 10000 / 1e3).toFixed(0)} KB per 10,000), built in ${(buildMs / 1000).toFixed(1)} s -> ${path.relative(process.cwd(), LIB_FILE)}`);
        console.log(`core: ${core.n} prompts, ${core.canon.length} requests, ${(fs.statSync(CORE_FILE).size / 1e3).toFixed(0)} KB -> ${path.relative(process.cwd(), CORE_FILE)}`);
        return;
    }
    // ---- eval: held-out prompts (another seed, more typos), parser alone against parser + library
    const held = buildLibrary({ n: opt('held', 2000), seed: seed + 777, rate: 0.2 });
    const sets = { full: lib, core: coreOf(lib, coreN) };
    console.log(`size: ${(gz.length / lib.n * 10000 / 1e3).toFixed(0)} KB per 10,000 prompts (gzip); ${lib.n} prompts = ${(gz.length / 1e6).toFixed(2)} MB`);
    let alone = 0;
    const want = held.canon.map((c) => ED.decodeDesign(c[1]));
    for (const e of held.entries) if (same(ED.parsePrompt(e[0]).design, want[e[1]])) alone++;
    console.log(`held-out prompts: ${held.entries.length}; the parser alone reads ${(alone / held.entries.length * 100).toFixed(1)} % of them as meant`);
    for (const [name, data] of Object.entries(sets)) {
        t0 = performance.now();
        const L = LIB.makeLibrary(data);
        const idxMs = performance.now() - t0;
        let ok = 0, ms = 0, worst = 0;
        for (const e of held.entries) {
            const t = performance.now();
            const r = LIB.understand(e[0], L);
            const dt = performance.now() - t; ms += dt; worst = Math.max(worst, dt);
            if (same(r.design, want[e[1]])) ok++;
        }
        console.log(`with the ${name} library (${data.entries.length} prompts; index built in ${idxMs.toFixed(0)} ms): ${(ok / held.entries.length * 100).toFixed(1)} % as meant; lookup and design ${(ms / held.entries.length).toFixed(2)} ms on average, ${worst.toFixed(1)} ms at worst`);
    }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
