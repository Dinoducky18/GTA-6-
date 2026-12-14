// The hundred people of Port Meridian: who can be seen in the game. Every entry is a
// set of numbers (sex, age, muscle, weight, the mix of three broad looks, some forty
// face sliders), clothes, hair and a few habits, all made here from a fixed seed, so the
// same hundred are there on every start. None is modelled on a real person or on a
// character of any game: the numbers are drawn from ranges, the names of the jobs are
// the only labels.
//
//   ROSTER            the list: { id, job, female, body, face, height, skin, tone, outfit, top,
//                     bottom, shoes, hat, glasses, bag, hairStyle, hairColor, beard, eye, brow,
//                     voice (pitch, 1 is average), gait, ... }
//   rosterLook(id)    a `look` for FigurePool.make() that is exactly that person
//   pickLook(role, where, rnd)   a look for a role: 'ped', 'driver', 'officer', 'shop', 'medic' ...
//   resolveLook(look) which entry an old-style look (skin, shirt, pants, hair, height, width,
//                     build, belly, female, hairStyle, sleeves, shorts, shoes) becomes, and
//                     which of its colours it overrides
//
// The four playable characters (roster.js CAST) have entries of their own: 'mara', 'dez',
// 'lena' and 'tomas'. Their look carries the id; look.outfit (an id of crime/record.js
// OUTFITS) picks the cut of their clothes from the WARDROBE entries built for them, and
// the look's shirt, pants and shoes colours dye it. A look without an id is matched as an
// old-style look.
//   SHAPES            ROSTER and WARDROBE: every entry the meshes are built for

import { MINI } from '../core/edition.js';     // (round 19: the Mini edition keeps its people as they were)
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
// (round 21) a city's own people (data/cities/<id>.js `people`): `places`, who walks in each class of place (the shares of each
// job, as PLACE below; a class the city does not list keeps the game's), and `dress`, what they wear there: rules
// { jobs: [...], where: [...], p, shirt: [colours], pants: [colours] }, the first that fits and wins its chance dyes the clothes
const CITY_PPL = CITYMAP ? CITY_DEF.people || null : null;      // (the city module's `people` field; CITY_PEOPLE below is the hook a city's own code may set)
function cityDress(look, e, where, rnd) {
    for (const r of CITY_PPL.dress) {
        if ((r.jobs && !r.jobs.includes(e.job)) || (r.where && !r.where.includes(where)) || rnd() >= (r.p ?? 1)) continue;
        const dye = { ...(look.dye || {}) };
        if (r.shirt) dye.shirt = r.shirt[Math.floor(rnd() * r.shirt.length) % r.shirt.length];
        if (r.pants) dye.pants = r.pants[Math.floor(rnd() * r.pants.length) % r.pants.length];
        look.dye = dye;
        return;
    }
}

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const HAIR_STYLES = ['short', 'cropped', 'afro', 'curls', 'long', 'ponytail', 'bun', 'braids', 'bald', 'receding', 'bob', 'fringe', 'mohawk', 'dreads', 'undercut', 'buzz'];
export const BEARDS = ['none', 'stubble', 'moustache', 'goatee', 'shortbeard', 'fullbeard'];
const HAIR_COL = { black: 0x0c0a09, dark: 0x1f1610, brown: 0x3b2716, chestnut: 0x5a3418, auburn: 0x6e2c14, blond: 0xb89455, sand: 0x8c6f44, grey: 0x8a8a88, white: 0xd8d6d0, red: 0x8a3212 };
const FACE = ['head-oval', 'head-round', 'head-square', 'head-rectangular', 'head-triangular', 'head-invertedtriangular', 'head-diamond'];
// sliders and how far they are pushed (most a little, a few a lot: that is what makes a face)
const SLIDERS = [
    ['head-scale-horiz', 0.4], ['head-scale-vert', 0.4], ['head-scale-depth', 0.4], ['head-fat', 0.35], ['forehead-scale-vert', 0.6], ['forehead-temple', 0.6], ['forehead-nubian', 0.5],
    ['eyebrows-angle', 0.7], ['eyebrows-trans', 0.7], ['eye-scale', 0.6], ['eye-height1', 0.6], ['eye-height2', 0.6], ['eye-height3', 0.5], ['eye-corner1', 0.7], ['eye-corner2', 0.7],
    ['eye-trans', 0.5], ['eye-bag', 0.7], ['eye-eyefold', 0.6], ['eye-push1', 0.5], ['eye-push2', 0.5],
    ['nose-scale-vert', 0.7], ['nose-scale-horiz', 0.8], ['nose-scale-depth', 0.8], ['nose-hump', 0.9], ['nose-curve', 0.8], ['nose-point', 0.8], ['nose-point-width', 0.8], ['nose-width1', 0.7], ['nose-width2', 0.7],
    ['nose-width3', 0.7], ['nose-nostrils-width', 0.8], ['nose-greek', 0.6], ['nose-volume', 0.8], ['nose-flaring', 0.7], ['nose-base', 0.6], ['nose-septumangle', 0.5],
    ['mouth-scale-horiz', 0.8], ['mouth-scale-vert', 0.6], ['mouth-upperlip-volume', 0.8], ['mouth-lowerlip-volume', 0.8], ['mouth-upperlip-height', 0.6], ['mouth-lowerlip-height', 0.6], ['mouth-angles', 0.6],
    ['mouth-cupidsbow', 0.6], ['mouth-laugh-lines', 0.6], ['mouth-philtrum-volume', 0.5], ['mouth-trans', 0.3],
    ['chin-width', 0.8], ['chin-height', 0.7], ['chin-prominent', 0.8], ['chin-jaw-drop', 0.4], ['chin-bones', 0.8], ['chin-cleft', 0.7], ['chin-prognathism', 0.4],
    ['cheek-bones', 0.9], ['cheek-volume', 0.45], ['cheek-inner', 0.5], ['cheek-trans', 0.4],
    ['ear-scale', 0.6], ['ear-wing', 0.8], ['ear-lobe', 0.7], ['ear-rot', 0.5], ['ear-flap', 0.5],
    ['neck-scale-horiz', 0.5], ['neck-scale-depth', 0.4], ['neck-double', 0.4],
    ['asym-jaw-1', 0.35], ['asym-nose-1', 0.4], ['asym-eye-1', 0.3], ['asym-mouth-1', 0.35], ['asym-brown-1', 0.4], ['asym-cheek-1', 0.3],
];

// jobs: how many, who, in what. Colours: null keeps the cloth's own.
const P = {
    navy: 0x1a2644, black: 0x15161a, charcoal: 0x2e3034, grey: 0x6c7076, white: 0xe8e8e4, cream: 0xd8ceb8, khaki: 0x8a7a58, olive: 0x4a5236, brown: 0x4a3626, tan: 0xa08460, denim: null, red: 0x9a2424, burgundy: 0x5c1c28,
    green: 0x2a6a44, teal: 0x1e6a70, sky: 0x4a8ac0, blue: 0x24488c, yellow: 0xd8b030, orange: 0xd86a20, pink: 0xc8708a, purple: 0x5a3a7a, hivis: 0xd8d020, hiorange: 0xe86818, scrubs: 0x3a8a84, chefw: 0xeeeeea,
};
// (round 10: the outfits made in Blender, outfits_r10.glb, as kinds of their own; they keep their own
// colours and prints, R10_OWN below)
const R10 = { uniform: ['r10_police'], para: ['r10_paramedic'], hivis: ['r10_hivis'], tourist: ['r10_tourist'], baggy: ['r10_street'], track: ['r10_track'], beach: ['r10_beach_m'], swim: ['r10_swim_m'], club: ['r10_club_m'], bikini: ['r10_bikini_f'], clubf: ['r10_club_f'] };
const M = { tee: ['male_casualsuit02', 'male_casualsuit04', 'male_casualsuit06'], shirt: ['male_casualsuit01', 'male_casualsuit03'], jacket: ['male_casualsuit05'], suit: ['male_elegantsuit01'], work: ['male_worksuit01'], ...R10 };
const F = { tee: ['female_casualsuit01'], shorts: ['female_casualsuit02'], smart: ['female_elegantsuit01'], sport: ['female_sportsuit01'], suit: ['male_elegantsuit01'], work: ['male_worksuit01'], shirt: ['male_casualsuit01'], jacket: ['male_casualsuit05'], ...R10 };
export const R10_OUTFITS = ['r10_beach_m', 'r10_swim_m', 'r10_bikini_f', 'r10_tourist', 'r10_hivis', 'r10_police', 'r10_paramedic', 'r10_street', 'r10_track', 'r10_club_f', 'r10_club_m'];
const R10_OWN = new Set(R10_OUTFITS);
const JOBS = [
    // job, count, share of women, age range, kinds of outfit (m), (f), top colours, bottom colours, shoes, hats, extras
    { job: 'office', n: 14, f: 0.5, age: [0.05, 0.55], m: ['suit', 'suit', 'shirt'], w: ['smart', 'smart', 'suit'], top: [P.charcoal, P.navy, P.grey, P.black, null, P.cream, P.burgundy], bottom: [P.charcoal, P.navy, P.black, P.grey], shoes: ['shoes04', 'shoes01'], glasses: 0.3, bag: 0.3 },
    { job: 'police', n: 8, f: 0.4, age: [0.05, 0.45], m: ['shirt', 'uniform', 'uniform'], w: ['shirt', 'uniform', 'uniform'], top: [P.navy], bottom: [P.navy], shoes: ['shoes03'], hat: ['peaked'], fit: 0.7 },
    { job: 'medic', n: 4, f: 0.5, age: [0.05, 0.5], m: ['tee', 'para', 'para'], w: ['tee', 'para', 'para'], top: [P.scrubs, 0x3a6aa8], bottom: [P.scrubs, 0x3a6aa8], same: true, shoes: ['shoes05'] },
    { job: 'builder', n: 6, f: 0.17, age: [0.05, 0.6], m: ['work', 'tee', 'hivis', 'hivis'], w: ['work', 'hivis'], top: [P.hivis, P.hiorange, P.grey], bottom: [P.denim, P.khaki, P.navy], shoes: ['shoes03'], hat: ['hardhat'], fit: 0.6 },
    { job: 'mechanic', n: 4, f: 0.25, age: [0.05, 0.6], m: ['work'], w: ['work'], top: [P.navy, P.charcoal, 0x3a4658], bottom: [P.navy], same: true, shoes: ['shoes03'], hat: [null, 'cap'] },
    { job: 'farmer', n: 3, f: 0.33, age: [0.3, 0.75], m: ['work', 'shirt'], w: ['work'], top: [P.red, P.olive, P.tan], bottom: [P.denim, P.brown], shoes: ['shoes03'], hat: ['fedora'] },
    { job: 'chef', n: 3, f: 0.33, age: [0.1, 0.6], m: ['shirt'], w: ['shirt'], top: [P.chefw], bottom: [P.black, 0x3a3a40], shoes: ['shoes04'], hat: ['chef'] },
    { job: 'pilot', n: 3, f: 0.33, age: [0.15, 0.55], m: ['suit'], w: ['suit'], top: [P.navy], bottom: [P.navy], shoes: ['shoes04'], hat: ['peaked'], glasses: 0.4 },
    { job: 'shop', n: 5, f: 0.6, age: [0.05, 0.65], m: ['tee', 'shirt'], w: ['tee', 'smart'], top: [P.green, P.red, P.teal, P.burgundy], bottom: [P.black, P.khaki, P.denim], shoes: ['shoes06', 'shoes04'] },
    { job: 'jogger', n: 6, f: 0.5, age: [0.0, 0.45], m: ['tee'], w: ['sport', 'shorts'], top: [P.orange, P.sky, P.yellow, P.pink, P.white, null], bottom: [P.black, P.navy, P.grey], shoes: ['shoes05', 'shoes06', 'shoes02'], fit: 0.8, hat: [null, null, 'cap'] },
    { job: 'tourist', n: 8, f: 0.5, age: [0.1, 0.8], m: ['tee', 'shirt', 'tourist', 'tourist'], w: ['shorts', 'tee', 'tourist'], top: [P.yellow, P.pink, P.sky, P.white, P.orange, null, P.teal], bottom: [P.khaki, P.cream, P.denim, P.tan], shoes: ['shoes02', 'shoes06', 'shoes05'], hat: [null, 'cap', 'fedora'], bag: 0.6, glasses: 0.5 },
    { job: 'biker', n: 4, f: 0.25, age: [0.1, 0.6], m: ['jacket'], w: ['jacket'], top: [P.black, 0x241c18], bottom: [P.black, P.denim], shoes: ['shoes03'], hat: [null, 'helmet'], beard: 0.7 },
    { job: 'student', n: 8, f: 0.5, age: [0.0, 0.08], m: ['tee', 'jacket', 'track'], w: ['tee', 'shorts', 'sport', 'track'], top: [P.purple, P.green, null, P.red, P.grey, P.white, P.blue], bottom: [P.denim, P.black, P.olive], shoes: ['shoes06', 'shoes05', 'shoes02'], bag: 0.8, hat: [null, null, 'beanie', 'cap'] },
    { job: 'pensioner', n: 8, f: 0.5, age: [0.62, 0.9], m: ['shirt', 'jacket', 'suit'], w: ['smart', 'tee'], top: [P.cream, P.grey, P.olive, P.burgundy, P.tan, null], bottom: [P.brown, P.grey, P.khaki, P.charcoal], shoes: ['shoes01', 'shoes04'], glasses: 0.6, hat: [null, null, 'fedora'] },
    // (round 10) beachgoers in swimwear and nightlife in club clothes
    { job: 'beach', n: 5, f: 0.5, age: [0.0, 0.5], m: ['beach', 'swim', 'swim'], w: ['bikini', 'bikini', 'beach'], top: [null], bottom: [null], shoes: ['shoes06', 'shoes02'], hat: [null, null, 'cap'], glasses: 0.6, fit: 0.75 },
    { job: 'nightlife', n: 4, f: 0.5, age: [0.0, 0.3], m: ['club', 'club', 'baggy'], w: ['clubf', 'clubf', 'smart'], top: [null], bottom: [null], shoes: ['shoes04', 'shoes01', 'shoes06'], glasses: 0.1 },
    { job: 'street', n: 15, f: 0.5, age: [0.0, 0.6], m: ['tee', 'tee', 'shirt', 'jacket', 'baggy', 'track'], w: ['tee', 'shorts', 'smart', 'sport', 'track'], top: [null, P.red, P.black, P.white, P.green, P.orange, P.teal, P.purple, P.blue, P.grey, P.yellow], bottom: [P.denim, P.denim, P.black, P.khaki, P.olive, P.grey], shoes: ['shoes06', 'shoes05', 'shoes02', 'shoes01', 'shoes04'], hat: [null, null, null, 'cap', 'beanie'], glasses: 0.15, bag: 0.2 },
    // (round 28) more people: school teens, the gym, store staff, nurses, security, delivery riders, commuters dressed for rain
    // and cold, parents out with shopping, the very old. They come after the hundred (built from a random sequence of their own,
    // so the hundred are exactly as before) and each draws a body type (slim, average, heavy, athletic, tall, short)
    { job: 'teen', n: 14, f: 0.5, age: [0.0, 0.0], teen: true, m: ['tee', 'tee', 'track', 'jacket', 'baggy'], w: ['tee', 'shorts', 'sport', 'track'], top: [null, P.purple, P.red, P.black, P.white, P.green, P.sky, P.yellow, P.grey, P.pink], bottom: [P.denim, P.black, P.grey, P.navy, P.olive], shoes: ['shoes06', 'shoes05', 'shoes02'], bag: 0.85, bagKind: 'backpack', hat: [null, null, null, 'cap', 'beanie'] },
    { job: 'gym', n: 8, f: 0.5, age: [0.0, 0.35], m: ['tee', 'tee', 'track'], w: ['sport', 'sport', 'shorts'], top: [P.black, P.grey, P.white, P.red, P.teal, P.pink, P.sky], bottom: [P.black, P.charcoal, P.navy, P.grey], shoes: ['shoes05', 'shoes02'], fit: 0.95, bag: 0.6, bagKind: 'shoulder', hat: [null, null, 'cap'], bodies: ['athletic', 'athletic', 'slim', 'average', 'heavy'] },
    { job: 'staff', n: 8, f: 0.55, age: [0.0, 0.6], m: ['tee', 'shirt'], w: ['tee', 'smart', 'shirt'], top: [0x1f5a9a, 0xc02a2a, 0x2a7a3a, 0xe8a020, 0x5a2a6a, P.black], bottom: [P.black, P.khaki, P.charcoal], shoes: ['shoes06', 'shoes04', 'shoes01'], hat: [null, null, null, 'cap'] },
    { job: 'nurse', n: 6, f: 0.65, age: [0.05, 0.55], m: ['tee'], w: ['tee'], top: [P.scrubs, 0x6a8ac8, 0x5a2a4a, 0x2a3a6a, 0x7ab0c8], bottom: [P.scrubs], same: true, shoes: ['shoes05', 'shoes06'], glasses: 0.25 },
    { job: 'security', n: 5, f: 0.2, age: [0.1, 0.6], m: ['shirt', 'jacket'], w: ['shirt'], top: [P.black, P.white, 0x2a2e3a], bottom: [P.black, P.charcoal], shoes: ['shoes03'], hat: [null, 'peaked'], fit: 0.6, bodies: ['heavy', 'athletic', 'tall', 'average'] },
    { job: 'delivery', n: 5, f: 0.3, age: [0.0, 0.4], m: ['tee', 'work'], w: ['tee'], top: [0x5a3a20, P.orange, 0x2a5a9a, P.red, P.green], bottom: [P.black, P.khaki, P.navy], shoes: ['shoes06', 'shoes03'], hat: ['cap', 'cap', null], bag: 0.75, bagKind: 'backpack' },
    { job: 'commuter', n: 10, f: 0.5, age: [0.05, 0.6], m: ['jacket', 'jacket', 'suit'], w: ['jacket', 'smart', 'suit'], top: [P.charcoal, P.navy, P.olive, P.black, P.tan, P.burgundy, 0x3a4a5a], bottom: [P.charcoal, P.black, P.navy, P.denim], shoes: ['shoes04', 'shoes01', 'shoes03'], hat: [null, null, 'beanie'], bag: 0.5, glasses: 0.3, rain: true },
    { job: 'parent', n: 8, f: 0.55, age: [0.1, 0.4], m: ['tee', 'shirt', 'jacket'], w: ['tee', 'shorts', 'smart'], top: [null, P.cream, P.sky, P.green, P.white, P.burgundy, P.grey], bottom: [P.denim, P.khaki, P.black], shoes: ['shoes06', 'shoes02', 'shoes04'], bag: 0.6, glasses: 0.25, hat: [null, null, 'cap'] },
    { job: 'elder', n: 6, f: 0.5, age: [0.78, 1.0], m: ['shirt', 'jacket'], w: ['smart', 'tee'], top: [P.cream, P.grey, P.tan, P.olive, P.white], bottom: [P.grey, P.brown, P.khaki], shoes: ['shoes01', 'shoes04'], glasses: 0.75, hat: [null, 'fedora', 'beanie'], bodies: ['slim', 'average', 'short', 'short', 'heavy'] },
];
// outfits that bring their own shoes need none
const OWN_SHOES = {};
const SLEEVE = { male_casualsuit01: 1, male_casualsuit03: 1, male_casualsuit05: 1, male_elegantsuit01: 1, female_elegantsuit01: 1, r10_track: 1 };

function person(r, id, job, female, o0 = {}) {
    let o = o0;
    const J = JOBS.find((j) => j.job === job) || JOBS[JOBS.length - 1];
    const pick = (a) => a[Math.floor(r() * a.length) % a.length];
    const g = () => (r() + r() + r()) / 1.5 - 1;                       // -1 .. 1, mostly near 0
    const age = o.age ?? J.age[0] + r() * (J.age[1] - J.age[0]);
    // one of three broad looks leads; skin texture and tone follow it
    const lead = o.lead ?? Math.floor(r() * 3), mixin = r() * 0.3;
    const race = [0, 0, 0]; race[lead] = 1 - mixin; race[(lead + 1 + Math.floor(r() * 2)) % 3] += mixin;
    const dark = lead === 2 || (lead === 0 && r() < 0.12);
    const ageBand = age < 0.3 ? 0 : age < 0.62 ? 1 : 2;
    const variant = ageBand === 0 && !dark ? [0, 2, 4][lead === 1 ? 2 : Math.floor(r() * 2)] : 0;
    const skin = (ageBand === 0 ? (dark ? 6 : variant) : ageBand === 1 ? (dark ? 10 : 8) : (dark ? 14 : 12)) + (female ? 0 : 1);
    const tl = dark ? 0.72 + r() * 0.36 : lead === 1 ? 0.9 + r() * 0.1 : r() < 0.3 ? 0.74 + r() * 0.12 : 0.92 + r() * 0.1;
    const tone = dark ? [tl, tl, tl] : [tl, tl * (0.97 - (1 - tl) * 0.25), tl * (0.95 - (1 - tl) * 0.5)];
    const fitness = J.fit ?? 0.5;
    // (round 28) the newer groups draw a body type (the hundred keep theirs: this uses the random sequence only for them)
    if (J.n && JOBS.indexOf(J) > JOBS.findIndex((j) => j.job === 'street') && !o.body) {
        const bt = J.teen ? 'teen' : pick(J.bodies || ['slim', 'average', 'average', 'average', 'heavy', 'heavy', 'athletic', 'tall', 'short']);
        const B = { slim: [0.18, 0.34, 0.35, 0.5, 0], average: [0.42, 0.58, 0.4, 0.6, 0], heavy: [0.72, 0.96, 0.4, 0.62, 0], athletic: [0.3, 0.45, 0.75, 0.95, 0.01],
            tall: [0.35, 0.6, 0.45, 0.65, 0.07], short: [0.4, 0.65, 0.4, 0.55, -0.07], teen: [0.22, 0.42, 0.3, 0.45, -0.09] }[bt];
        o = { ...o, body: bt, weight: B[0] + r() * (B[1] - B[0]), muscle: B[2] + r() * (B[3] - B[2]) };
        o.height = (female ? 0.93 : 1.0) + B[4] + (r() - 0.5) * 0.04 - (age > 0.85 ? 0.03 : 0);
        if (J.teen) o.face = { 'head-age': -0.06, 'chin-width': -0.25, 'chin-prominent': -0.2, 'eye-scale': 0.15, 'nose-scale-vert': -0.2, 'nose-scale-horiz': -0.1, 'neck-scale-horiz': -0.35, 'head-fat': -0.15, 'cheek-volume': 0.15, ...(o.face || {}) };
    }
    const weight = o.weight ?? c01(0.5 + g() * 0.3 + (age > 0.5 ? 0.06 : 0) - (fitness - 0.5) * 0.2);
    const muscle = o.muscle ?? c01(0.45 + g() * 0.25 + (fitness - 0.5) * 0.4 - (age > 0.6 ? 0.12 : 0) + (female ? -0.05 : 0.05));
    const face = {};
    face[pick(FACE)] = 0.5 + r() * 0.5;
    for (const [name, amp] of SLIDERS) { const v = g() * amp * 0.95; if (Math.abs(v) > 0.1) face[name] = Math.max(-1, Math.min(1, v)); }
    face['head-age'] = Math.max(-0.06, (age - 0.3) * 0.8);      // (never younger than an adult's face)
    if (!female) { face['torso-vshape'] = (muscle - 0.4) * 0.8; face['upperarm-muscle'] = (muscle - 0.5) * 0.6; }
    face['stomach-tone'] = -(weight - 0.5) * 1.2;
    if (o.face) { for (const k of Object.keys(face)) if (!/^(torso|upperarm|stomach)/.test(k)) delete face[k]; Object.assign(face, o.face); }
    // hair: by age, sex and the leading look
    const grey = age > 0.55 ? c01((age - 0.5) * 2.2 + g() * 0.2) : age > 0.35 && r() < 0.2 ? 0.3 : 0;
    const base = lead === 0 && !dark ? pick(['dark', 'brown', 'chestnut', 'blond', 'sand', 'auburn', 'brown', 'red']) : pick(['black', 'black', 'dark']);
    const hairColor = grey > 0.75 ? (r() < 0.5 ? HAIR_COL.white : HAIR_COL.grey) : grey > 0.4 ? HAIR_COL.grey : HAIR_COL[base];
    let hairStyle;
    if (female) hairStyle = pick(dark ? ['afro', 'braids', 'curls', 'bun', 'dreads', 'long', 'cropped', 'ponytail'] : age > 0.6 ? ['bob', 'short', 'bun', 'curls', 'fringe'] : ['long', 'ponytail', 'bob', 'bun', 'fringe', 'curls', 'long', 'braids', 'undercut']);
    else hairStyle = pick(age > 0.5 ? ['receding', 'bald', 'short', 'cropped', 'receding', 'buzz'] : dark ? ['cropped', 'afro', 'buzz', 'dreads', 'curls', 'bald', 'short'] : ['short', 'cropped', 'fringe', 'undercut', 'buzz', 'curls', 'short', 'long', 'mohawk', 'ponytail']);
    const hat = o.hat !== undefined ? o.hat : J.hat ? pick(J.hat) : null;
    if (hat && ['afro', 'mohawk', 'bun', 'dreads', 'curls', 'long', 'fringe'].includes(hairStyle) && hat !== 'beanie') hairStyle = female ? 'ponytail' : 'short';
    const beard = female || J.teen ? 'none' : r() < (J.beard ?? 0.45) ? pick(['stubble', 'stubble', 'moustache', 'goatee', 'shortbeard', 'shortbeard', 'fullbeard']) : 'none';
    const kind = pick(female ? J.w : J.m), outfit = o.outfit ?? pick((female ? F : M)[kind]);
    let top = o.top !== undefined ? o.top : pick(J.top), bottom = o.bottom !== undefined ? o.bottom : J.same ? top : pick(J.bottom);
    if (R10_OWN.has(outfit) && o.top === undefined) { top = null; bottom = null; }       // (printed and uniform: worn as made)
    const height = o.height ?? (female ? 0.93 : 1.0) + g() * 0.045 - (age > 0.7 ? 0.02 : 0);
    const e = {
        id, job, female, height, body: { sex: female ? 0 : 1, age, muscle, weight, race, cup: female ? c01(0.45 + g() * 0.3) : undefined }, face,
        skin, tone, freckles: lead === 0 && !dark && r() < 0.3 ? 0.08 + r() * 0.2 : 0, scar: r() < 0.08, tattoo: !J.fit && r() < 0.12,
        outfit, top, bottom, shoes: OWN_SHOES[outfit] ? null : pick(J.shoes), shoeColor: null, hat, glasses: r() < (J.glasses ?? 0.1), bag: r() < (J.bag ?? 0.05) ? (J.bagKind || (job === 'student' ? 'backpack' : 'shoulder')) : null,
        hairStyle, hairColor, beard, stubble: beard === 'none' ? (female ? 0 : r() * 0.25) : beard === 'stubble' ? 0.75 : beard === 'moustache' || beard === 'goatee' ? 0.4 : 0.85,
        eye: lead === 0 && !dark ? Math.floor(r() * 4) : 0, brow: Math.floor(r() * 4), browColor: grey > 0.75 ? HAIR_COL.grey : HAIR_COL[base === 'blond' || base === 'sand' ? 'sand' : base],
        voice: +((female ? 1.18 : 0.86) + g() * 0.1 - (age > 0.6 ? 0.04 : 0)).toFixed(3),
        mood: pick(['calm', 'calm', 'calm', 'brisk', 'tired', 'cheerful', 'wary']),
        seed: r(),
    };
    if (o.body) e.build = o.body;      // (round 28: the body type drawn, for the tests and the report)
    if (J.teen) { e.teen = true; e.stubble = 0; e.voice = +(e.voice * 1.06).toFixed(3); }
    if (J.rain) e.rain = true;
    e.faceLines = MINI || J.teen ? 0 : Math.max(0, Math.min(1, (age - 0.22) * 1.25));      // (round 22: drawn on the skin near the camera, humans.js; not on the four who are played)
    // what they wear on the head, the nose and the back, with its colours [main, second, shiny]
    e.props = [];
    const HATC = { peaked: job === 'pilot' ? [0x1a2644, 0x101216, 0x08080a] : [0x18223c, 0x0c0e14, 0x08080a], hardhat: [[0xe8c818, 0xe8c818, 0xe8c818], [0xe8e8e4, 0xe8e8e4, 0xe8e8e4], [0xe86818, 0xe86818, 0xe86818]][Math.floor(r() * 3)], chef: [0xf0f0ec, 0xf0f0ec, 0xf0f0ec],
        helmet: [0x101012, 0x08080a, [0x141416, 0x8a1a1a, 0xd8d8d4][Math.floor(r() * 3)]], cap: [[top ?? 0x2a3a5a, 0x15161a, 0x15161a], [0x8a2a2a, 0x8a2a2a, 0x15161a], [0x26282c, 0x26282c, 0x26282c]][Math.floor(r() * 3)], beanie: [[0x3a3a40, 0x2a2a30, 0], [0x6a2a2a, 0x4a1a1a, 0], [0x2a4a3a, 0x1a3a2a, 0]][Math.floor(r() * 3)] };
    if (hat && hat !== 'fedora') e.props.push({ kind: hat, c: HATC[hat] });
    if (e.glasses) e.props.push({ kind: ['tourist', 'biker', 'pilot'].includes(job) && r() < 0.7 ? 'shades' : 'glasses', c: [0x101010, [0x141414, 0x3a2412, 0x5a5a60][Math.floor(r() * 3)], 0x0a0a0c] });
    if (e.bag) e.props.push({ kind: e.bag, c: [[0x2a3a4a, 0x1a242e], [0x5a2a2a, 0x3a1a1a], [0x3a4a2a, 0x2a341e], [0x26262a, 0x18181a], [0x7a6a4a, 0x4a3e2a]][Math.floor(r() * 5)] });
    // how they move: older and heavier people take shorter steps and sway more
    const old = c01((age - 0.55) * 2.5), heavy = c01((weight - 0.55) * 2.5);
    e.gait = { stride: 0.98 + g() * 0.1 - old * 0.18 - heavy * 0.08 + (e.mood === 'brisk' ? 0.08 : 0), arms: 0.9 + g() * 0.3 - old * 0.3, bounce: 0.9 + g() * 0.25 - old * 0.3 + (e.mood === 'cheerful' ? 0.2 : 0),
        lean: 0.02 + g() * 0.03 + old * 0.09 + (e.mood === 'tired' ? 0.04 : 0), sway: 0.9 + g() * 0.3 + heavy * 0.7 + (female ? 0.25 : 0), cadence: 1 + g() * 0.06 - old * 0.1, stoop: old * 0.22 + (e.mood === 'tired' ? 0.06 : 0), width: heavy * 0.5 + (female ? -0.1 : 0.1) };
    return e;
}
function c01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

function build() {
    const r = rng(0x5b5c0de), list = [];
    // the four who can be played (roster.js CAST; their `look` carries the id): faces, builds and
    // hair from the descriptions written for them there
    const play = (seed, id, female, o, extra) => {
        const e = Object.assign(person(rng(seed), id, 'street', female, { hat: null, bottom: null, ...o }), { glasses: false, bag: null, playable: true, beard: 'none', stubble: 0, faceLines: 0 });
        e.props = [];
        return Object.assign(e, extra);
    };
    // Mara Vance: about thirty, light brown skin, long straight black hair, quick dark eyes; medium height and build
    list.push(play(101, 'mara', true, { age: 0.12, lead: 0, weight: 0.44, muscle: 0.55, outfit: 'female_casualsuit01', top: 0x00abeb, height: 0.955,
        face: { 'head-oval': 0.6, 'cheek-bones': 0.45, 'chin-width': -0.25, 'chin-prominent': 0.2, 'nose-scale-horiz': -0.1, 'nose-point': 0.25, 'nose-hump': 0.1, 'eye-scale': 0.05, 'eye-corner2': 0.3, 'eyebrows-angle': 0.3, 'mouth-scale-horiz': 0.15, 'mouth-lowerlip-volume': 0.3, 'mouth-upperlip-volume': 0.15, 'forehead-scale-vert': -0.2, 'asym-nose-1': 0.15, 'asym-mouth-1': -0.12, 'head-age': 0, 'cheek-volume': -0.2, 'chin-height': 0.15 } },
        { name: 'Mara Vance', hairStyle: 'long', hairColor: HAIR_COL.black, browColor: HAIR_COL.black, eye: 0, shoes: 'shoes05', shoeColor: 0xe8e8e8, freckles: 0, scar: false, tattoo: false, body: { sex: 0, age: 0.12, muscle: 0.55, weight: 0.44, race: [0.6, 0, 0.4], cup: 0.5 }, skin: 4, tone: [0.74, 0.58, 0.44] }));
    // Dez Okafor: forties, very dark skin, shaved head, a short grey-flecked beard, a broken nose; tall and heavy in the shoulder
    list.push(play(202, 'dez', false, { age: 0.26, lead: 2, weight: 0.68, muscle: 0.85, outfit: 'male_worksuit01', top: 0xd8a020, bottom: 0x3a3a3a, height: 1.06,
        face: { 'head-square': 0.7, 'head-fat': 0.2, 'nose-hump': 0.85, 'nose-scale-horiz': 0.45, 'nose-flaring': 0.4, 'nose-point': -0.3, 'asym-nose-1': 0.55, 'nose-septumangle': 0.3, 'chin-width': 0.5, 'chin-prominent': 0.3, 'eyebrows-angle': -0.3, 'eye-scale': -0.15, 'eye-bag': 0.5, 'mouth-lowerlip-volume': 0.45, 'mouth-upperlip-volume': 0.3, 'neck-scale-horiz': 0.5, 'forehead-temple': -0.3, 'ear-scale': 0.2 } },
        { name: 'Dez Okafor', hairStyle: 'bald', hairColor: 0x3a3836, browColor: HAIR_COL.black, beard: 'shortbeard', stubble: 0.85, eye: 0, shoes: 'shoes03', shoeColor: 0x3a2a1c, skin: 7, tone: [0.7, 0.7, 0.7], scar: true }));
    // Lena Sorokin: late twenties, pale skin, long ash-blonde hair worn tied back, grey eyes, high cheekbones; slight and upright
    list.push(play(303, 'lena', true, { age: 0.04, lead: 0, weight: 0.3, muscle: 0.45, outfit: 'male_casualsuit01', top: 0xf2f2f2, bottom: 0x1a1a1a, height: 0.97,
        face: { 'head-oval': 0.5, 'head-invertedtriangular': 0.4, 'cheek-bones': 0.85, 'cheek-volume': -0.35, 'chin-width': -0.35, 'chin-height': 0.2, 'nose-scale-horiz': -0.3, 'nose-point': 0.3, 'nose-greek': 0.3, 'eye-scale': 0.15, 'eye-corner1': 0.2, 'eye-corner2': 0.35, 'eyebrows-angle': 0.15, 'mouth-scale-horiz': -0.1, 'mouth-upperlip-volume': -0.1, 'forehead-scale-vert': 0.15, 'neck-scale-horiz': -0.3, 'ear-scale': -0.2, 'asym-eye-1': 0.12, 'head-age': 0 } },
        { name: 'Lena Sorokin', hairStyle: 'ponytail', hairColor: 0xb4a684, browColor: HAIR_COL.sand, eye: 3, shoes: 'shoes04', shoeColor: 0x141414, freckles: 0, scar: false, skin: 0, tone: [1.02, 0.99, 0.97], tattoo: false }));
    // Tomas Reyes: fifty-five, olive-brown skin, grey hair under a dark cap, a grey moustache, reading glasses; small and neat
    list.push(play(404, 'tomas', false, { age: 0.46, lead: 0, weight: 0.56, muscle: 0.42, outfit: 'male_casualsuit05', top: 0x3a3a40, bottom: 0x2a2a2a, height: 0.93,
        face: { 'head-round': 0.5, 'nose-scale-vert': 0.3, 'nose-hump': 0.35, 'nose-point': -0.25, 'eye-bag': 0.6, 'eye-scale': -0.2, 'eyebrows-angle': -0.2, 'mouth-laugh-lines': 0.7, 'mouth-scale-horiz': 0.1, 'chin-width': 0.1, 'cheek-volume': 0.2, 'ear-scale': 0.3, 'ear-lobe': 0.4, 'neck-double': 0.3, 'head-age': 0.2 } },
        { name: 'Tomas Reyes', hairStyle: 'short', hairColor: HAIR_COL.grey, browColor: HAIR_COL.grey, beard: 'moustache', stubble: 0.4, eye: 0, hat: 'cap', glasses: true, shoes: 'shoes01', shoeColor: 0x141414, body: { sex: 1, age: 0.46, muscle: 0.42, weight: 0.56, race: [0.72, 0, 0.28] }, skin: 9, tone: [0.8, 0.68, 0.54],
            props: [{ kind: 'cap', c: [0x1c1d21, 0x1c1d21, 0x141416] }, { kind: 'glasses', c: [0x101010, 0x3a2412, 0x0a0a0c] }] }));
    for (const J of JOBS) {
        if (JOBS.indexOf(J) > JOBS.findIndex((j) => j.job === 'street')) continue;      // (round 28: the newer groups below)
        const n = J.job === 'street' ? 100 - list.length : J.n;      // (the street fills the hundred)
        const women = Math.round(n * J.f);
        for (let i = 0; i < n; i++) list.push(person(r, `${J.job}_${String(i + 1).padStart(2, '0')}`, J.job, i < women));
    }
    // (round 28) the newer groups, from a random sequence of their own (the hundred above are unchanged); the Mini edition
    // keeps its hundred (its people are drawn as blocks unless realistic people are switched on)
    if (!MINI) {
        const r2 = rng(0x28_7e09e);
        for (let k = JOBS.findIndex((j) => j.job === 'street') + 1; k < JOBS.length; k++) {
            const J = JOBS[k], women = Math.round(J.n * J.f);
            for (let i = 0; i < J.n; i++) list.push(person(r2, `${J.job}_${String(i + 1).padStart(2, '0')}`, J.job, i < women));
        }
    }
    return list;
}
export const ROSTER = build();
// What the playable characters can change into. Each of the four is one shape that has a
// row in every outfit, shoe, hat, pair of glasses, bag and mask it may wear (humans.js
// builds them while the game loads); what is worn is said by the look's `style`
// (game/style.js) and can change in play without anything being built. An old look names
// an outfit of crime/record.js OUTFITS instead: its cut is one of the meshes below.
const WEAR_KIND = { hoodie: 'jacket', track: 'jacket', parka: 'jacket', suit: 'suit', hivis: 'work', overalls: 'work', chinos: 'tee', beach: 'shorts' };
const WEAR_MESH = { jacket: () => 'male_casualsuit05', suit: () => 'male_elegantsuit01', work: () => 'male_worksuit01', tee: (f) => (f ? 'female_casualsuit01' : 'male_casualsuit06'), shorts: (f) => (f ? 'female_casualsuit02' : 'male_casualsuit06') };
export const OUTFIT_MESHES = ['male_casualsuit01', 'male_casualsuit02', 'male_casualsuit03', 'male_casualsuit04', 'male_casualsuit05', 'male_casualsuit06', 'male_elegantsuit01', 'male_worksuit01',
    'r10_beach_m', 'r10_swim_m', 'r10_tourist', 'r10_hivis', 'r10_police', 'r10_paramedic', 'r10_street', 'r10_track', 'r10_club_m'];      // (round 10 sets: the shops sell them)
export const OUTFIT_MESHES_F = ['female_casualsuit01', 'female_casualsuit02', 'female_elegantsuit01', 'female_sportsuit01', 'r10_bikini_f', 'r10_club_f'];
export const SHOE_MESHES = ['shoes01', 'shoes02', 'shoes03', 'shoes04', 'shoes05', 'shoes06'];
// (hats, glasses, bags and masks of props.js a playable character can put on; the fedora is a mesh of the pack)
export const WEAR_PROPS = ['cap', 'beanie', 'hardhat', 'helmet', 'peaked', 'glasses', 'shades', 'backpack', 'shoulder', 'bandana', 'facemask', 'balaclava'];
export const WARDROBE = [];      // (kept for older code: there are no copies of the four any more)
for (const e of ROSTER) {
    if (!e.playable) continue;
    e.wearable = e.female ? OUTFIT_MESHES.concat(OUTFIT_MESHES_F) : OUTFIT_MESHES.slice();
    e.shoesAll = SHOE_MESHES.slice();
    e.propsAll = WEAR_PROPS.slice();
    e.own = { outfit: e.outfit, shoes: e.shoes, top: e.top, bottom: e.bottom, shoeColor: e.shoeColor, hat: e.hat, props: e.props.slice(), hairStyle: e.hairStyle, hairColor: e.hairColor, browColor: e.browColor, brow: e.brow, beard: e.beard, stubble: e.stubble };
}
// The mesh an old outfit id is cut from, for a playable character (null: their own).
export function legacyMesh(entry, outfit) { const kind = WEAR_KIND[outfit]; return kind && entry ? WEAR_MESH[kind](entry.female) : null; }
// every shape the people's meshes are built for
// (round 29) Children, in three age bands. They are NOT in ROSTER: nothing that picks a person for the street, a job, a
// mission, a crime or a scene can ever pick one. Only game/kids.js draws them, beside an adult (KIDS, kidLook). A child is
// the same person-maker's numbers (skin, tone, face, hair, clothes) on a child's body: the pack's child and baby shapes laid
// over a slim young adult as a share by age (humanpack.js macroTargets), and the whole figure scaled to the child's standing
// height, not to an adult's hip (humans.js buildShape): so the head is big for the body and the legs short, as a child's are.
//   band 0: about 5 to 8, band 1: 9 to 12, band 2: 13 to 16
export const KID_BANDS = [
    { ages: '5-8', stature: [1.08, 1.3], child: 1, baby: 0.38, n: 8, nMini: 2, hold: true, speed: 1.05 },
    { ages: '9-12', stature: [1.3, 1.52], child: 0.88, baby: 0.06, n: 8, nMini: 2, hold: false, speed: 1.15 },
    { ages: '13-16', stature: [1.5, 1.72], child: 0.42, baby: 0, n: 8, nMini: 2, hold: false, speed: 1.25 },
];
// the block figures' proportions of a band (figure.js blockDims and blocksPlan; the lite build and the Mini without its pack)
export const KID_BLOCKS = [{ h: 0.68, leg: 0.84, trunk: 1.02, head: 1.2, w: 0.92 }, { h: 0.8, leg: 0.89, trunk: 1.04, head: 1.09, w: 0.94 }, { h: 0.9, leg: 0.97, trunk: 1.02, head: 1.03, w: 0.96 }];
const KID_JOB = { job: 'child', m: ['tee', 'tee', 'shirt', 'track', 'jacket'], w: ['tee', 'shorts', 'sport', 'track', 'tee'],
    top: [null, P.red, P.sky, P.yellow, P.green, P.purple, P.pink, P.orange, P.white, P.teal, P.blue, 0x7ab0c8, 0xf0a0a0], bottom: [P.denim, P.denim, P.navy, P.black, P.khaki, P.grey, P.olive],
    shoes: ['shoes06', 'shoes05', 'shoes02'] };
const KID_FACE = { 'head-age': -0.85, 'eye-scale': 0.45, 'nose-scale-vert': -0.45, 'nose-scale-horiz': -0.3, 'nose-scale-depth': -0.35, 'nose-point': 0.2, 'chin-width': -0.4, 'chin-prominent': -0.45, 'chin-height': -0.3,
    'cheek-volume': 0.35, 'cheek-bones': -0.3, 'head-fat': 0.2, 'neck-scale-horiz': -0.5, 'neck-scale-depth': -0.3, 'mouth-scale-horiz': -0.2, 'eyebrows-trans': 0.15, 'forehead-scale-vert': 0.25, 'ear-scale': -0.1 };
function kid(r, id, band, female) {
    const B = KID_BANDS[band], pick = (a) => a[Math.floor(r() * a.length) % a.length];
    const kind = pick(female ? KID_JOB.w : KID_JOB.m), outfit = pick((female ? F : M)[kind]);
    const e = person(r, id, 'street', female, { age: 0, weight: 0.25 + r() * 0.35, muscle: 0.3 + r() * 0.2, outfit, hat: r() < 0.15 ? 'cap' : null, face: {} });
    // a child's face: the person's own random sliders, softer, on a child's (more so the younger)
    const young = 1 - band * 0.35;
    for (const [name, amp] of SLIDERS) { const v = ((r() + r() + r()) / 1.5 - 1) * amp * 0.5; if (Math.abs(v) > 0.08) e.face[name] = v; }
    e.face[pick(FACE)] = 0.3 + r() * 0.4;
    for (const [k, v] of Object.entries(KID_FACE)) e.face[k] = Math.max(-1, Math.min(1, (e.face[k] || 0) * 0.5 + v * young));
    const stature = B.stature[0] + r() * (B.stature[1] - B.stature[0]) - (female && band === 2 ? 0.03 : 0);
    Object.assign(e, {
        job: 'child', kid: band, stature: +stature.toFixed(3), height: +(stature / 1.76).toFixed(3),
        top: R10_OWN.has(outfit) ? null : pick(KID_JOB.top), bottom: R10_OWN.has(outfit) ? null : pick(KID_JOB.bottom), shoes: pick(KID_JOB.shoes),
        beard: 'none', stubble: 0, faceLines: 0, tattoo: false, scar: false, glasses: r() < 0.08, freckles: e.freckles ? e.freckles * 1.4 : r() < 0.15 ? 0.15 : 0,
        hairStyle: female ? pick(e.hairStyle === 'afro' || e.hairStyle === 'braids' || e.hairStyle === 'curls' ? ['braids', 'curls', 'afro', 'ponytail', 'bun'] : ['long', 'ponytail', 'bob', 'fringe', 'braids', 'ponytail', 'bun'])
            : pick(['short', 'cropped', 'fringe', 'curls', 'buzz', 'short', e.hairStyle === 'afro' ? 'afro' : 'cropped']),
        voice: +((female ? 1.32 : 1.26) - band * (female ? 0.05 : 0.1) + (r() - 0.5) * 0.06).toFixed(3), mood: pick(['calm', 'cheerful', 'cheerful', 'brisk']),
    });
    if (e.hat && ['afro', 'bun', 'curls', 'long', 'fringe'].includes(e.hairStyle)) e.hairStyle = female ? 'ponytail' : 'short';
    e.browColor = e.hairColor;
    e.body.kid = { child: B.child, baby: B.baby }; e.body.cup = undefined; e.body.age = 0;
    // what they wear on the head, the nose and the back: a cap, glasses, a school backpack
    e.props = [];
    if (e.hat) e.props.push({ kind: 'cap', c: [[pick(KID_JOB.top.filter(Boolean)), 0x15161a, 0x15161a], [0x2a4a8a, 0x2a4a8a, 0x15161a]][Math.floor(r() * 2)] });
    if (e.glasses) e.props.push({ kind: 'glasses', c: [0x101010, [0x1a3a8a, 0x8a1a3a, 0x141414][Math.floor(r() * 3)], 0x0a0a0c] });
    if (r() < 0.45 + band * 0.15) e.props.push({ kind: 'backpack', c: [[0xc02a2a, 0x7a1a1a], [0x2a4a9a, 0x1a2a5a], [0xe8a020, 0x8a5a10], [0x2a8a4a, 0x1a5a2a], [0x8a3a9a, 0x4a1a5a], [0x26262a, 0x18181a]][Math.floor(r() * 6)] });
    e.bag = e.props.some((p) => p.kind === 'backpack') ? 'backpack' : null;
    // a child's walk: livelier arms and bounce, upright, no stoop (steps come from the shorter legs by themselves: mocapgait.js)
    e.gait = { stride: 1 + (r() - 0.5) * 0.08, arms: 1.15 + r() * 0.25, bounce: 1.2 + r() * 0.3 - band * 0.12, lean: 0.01 + (r() - 0.5) * 0.02, sway: 0.75 + r() * 0.25, cadence: 1.02 + r() * 0.06, stoop: 0, width: -0.05 };
    return e;
}
export const KIDS = (() => {
    const r = rng(0x29_c41d), out = [];
    KID_BANDS.forEach((B, band) => { const n = MINI ? B.nMini : B.n; for (let i = 0; i < n; i++) out.push(kid(r, `child${band}_${String(i + 1).padStart(2, '0')}`, band, i % 2 === 0)); });
    return out;
})();
// every shape the people's meshes are built for
export const SHAPES = ROSTER.concat(WARDROBE, KIDS);
const BY_ID = new Map(SHAPES.map((e) => [e.id, e]));
// A child's look for FigurePool.make() (game/kids.js): one of KIDS of the band, in colours of the moment; with the block
// figures, the band's proportions and colours of their own (there is no pack to draw the person with)
const KID_SKIN = [0xf1c8a8, 0xe0ac86, 0xc68c64, 0x9a6a46, 0x6e4a32, 0xf6d6bc];
const KID_HAIR = [0x1a1410, 0x3a2a1a, 0x6a4a2a, 0xb08a50, 0xd8c890, 0x7a2a1a];
export function kidLook(band, rnd = Math.random, female = rnd() < 0.5) {
    const list = KIDS.filter((e) => e.kid === band && e.female === female), e = list.length ? list[Math.floor(rnd() * list.length) % list.length] : KIDS.find((k) => k.kid === band) || KIDS[0];
    const K = KID_BLOCKS[band], pick = (a) => a[Math.floor(rnd() * a.length) % a.length];
    const look = { ...rosterLook(e), kid: band, kidLeg: K.leg, kidTrunk: K.trunk, kidHead: K.head, height: e ? e.height : K.h, width: K.w, build: 0.9, belly: 1,
        skin: pick(KID_SKIN), shirt: pick(KID_JOB.top.filter(Boolean)), pants: pick(KID_JOB.bottom.filter(Boolean)), hair: pick(KID_HAIR), shoes: pick([0xe8e8e8, 0x2a4a8a, 0xc02a2a, 0x141414]), hat: pick(KID_JOB.top.filter(Boolean)) };
    look.height = K.h * (e.stature / ((KID_BANDS[band].stature[0] + KID_BANDS[band].stature[1]) / 2));      // (blocks: the band's height, by this child's)
    look.hairStyle = e.hat ? 3 : e.female ? 1 : 0;
    // clothes of the moment: re-dyed from the children's palette (the shape is the same)
    if (!MINI) { const t = pick(KID_JOB.top.concat(CASUAL_KID)), b = pick(KID_JOB.bottom); const dye = {}; if (typeof t === 'number' && e.top !== null) dye.shirt = t; if (typeof b === 'number' && e.bottom !== null) dye.pants = b; if (Object.keys(dye).length) look.dye = dye; look.fseed = rnd(); }
    return look;
}
const CASUAL_KID = [0xe85a5a, 0x5ab0e8, 0xf0d040, 0x60c080, 0xb080d0, 0xff9a50];
export function rosterEntry(id) { return BY_ID.get(id) || null; }
// (round 23f) The four playable people as they were made, before a city's cast (citycast.js) makes them over into its own:
// the grand heists (game/grand/visitors.js) bring Miami's four and the other cities' fours to any city.
export const PRISTINE = new Map(ROSTER.filter((e) => e.playable).map((e) => [e.id, structuredClone(e)]));
// A person of another city's cast, added as a shape of its own (drawn like everyone else; never picked for the street).
// Only while the game loads, before the people's meshes are built (figure.js builds them for SHAPES).
export function addShape(e) { if (!e || !e.id) return null; if (BY_ID.has(e.id)) return BY_ID.get(e.id); SHAPES.push(e); BY_ID.set(e.id, e); return e; }

const LEGACY_HAIR = { bald: 2, receding: 0, buzz: 0, short: 0, cropped: 0 };
// An old-style look that is exactly this person (other code reads height, width, female ...).
export function rosterLook(idOrEntry) {
    const e = typeof idOrEntry === 'string' ? BY_ID.get(idOrEntry) : idOrEntry;
    if (!e) return {};
    const hat = e.hat === 'peaked' ? 4 : e.hat ? 3 : null;
    return {
        id: e.id, female: e.female, height: e.height, width: 0.92 + e.body.weight * 0.2, build: 0.86 + e.body.weight * 0.3 + e.body.muscle * 0.14, belly: 1 + Math.max(0, e.body.weight - 0.5) * 0.7,
        hairStyle: hat ?? LEGACY_HAIR[e.hairStyle] ?? (e.female ? 1 : 0), sleeves: SLEEVE[e.outfit] ? 1 : 0, shorts: e.outfit === 'female_casualsuit02', gait: e.gait, voice: e.voice,
    };
}

// Who is about, by role and place. where: a district class or '' ('downtown', 'harbor',
// 'industry', 'airfield', 'beach', 'hills', 'old', 'forest'); rnd: a random function.
// (round 21: exported so that a city's own module, world/cities/<id>/, can set its own shares; and CITY_PEOPLE.vary(look, entry,
// role, where, rnd), when a city sets it, has the last word on each look that is picked: the clothes of its climate. Unset: nothing changes)
export const CITY_PEOPLE = { vary: null };
// (round 28) the weather now, set by people.js every frame (rain 0 .. 1)
export const PEOPLE_WEATHER = { rain: 0 };
export const PLACE = {
    downtown: { commuter: 2.5, staff: 1, security: 0.6, delivery: 0.8, teen: 0.8, parent: 0.8, nurse: 0.4, gym: 0.4, office: 6, street: 3, nightlife: 0.8, student: 1.5, tourist: 1.5, shop: 1, pensioner: 0.8, jogger: 0.6, biker: 0.3 },
    harbor: { delivery: 0.8, security: 0.6, commuter: 0.5, builder: 3, mechanic: 2, street: 2, office: 0.5, biker: 0.6, tourist: 0.4 },
    industry: { delivery: 0.6, security: 0.5, builder: 3, mechanic: 3, street: 1.5, biker: 0.8 },
    airfield: { security: 0.8, commuter: 1, staff: 0.6, pilot: 3, mechanic: 1.5, tourist: 2, office: 1, street: 1 },
    beach: { gym: 1.5, teen: 2, parent: 2, elder: 0.6, tourist: 5, beach: 5, jogger: 3, student: 2, street: 2, pensioner: 1, shop: 0.6, nightlife: 0.5 },
    hills: { gym: 1, parent: 1.5, elder: 1.2, teen: 0.6, jogger: 3, pensioner: 2, office: 2, street: 2, tourist: 0.6 },
    old: { elder: 1.5, parent: 1, teen: 1, staff: 1, commuter: 1, delivery: 0.6, nurse: 0.4, pensioner: 3, street: 3, nightlife: 1, shop: 1.5, student: 1.5, tourist: 1.5, chef: 0.6, office: 1 },
    forest: { parent: 0.8, elder: 0.4, farmer: 4, jogger: 2, tourist: 2, street: 1, biker: 0.6 },
    '': { commuter: 1.2, parent: 1, teen: 0.8, staff: 0.6, delivery: 0.5, gym: 0.4, elder: 0.5, nurse: 0.3, security: 0.3, street: 3, office: 2, student: 1, tourist: 1, pensioner: 1, jogger: 0.7, shop: 0.6, builder: 0.6, biker: 0.3, mechanic: 0.3 },
};
const ROLE = { officer: ['police'], police: ['police'], medic: ['medic'], beach: ['beach'], nightlife: ['nightlife'], club: ['nightlife'], shop: ['shop', 'chef'], chef: ['chef'], pilot: ['pilot'], farmer: ['farmer'], builder: ['builder'], mechanic: ['mechanic'],
    // (round 22: the roles the scenes of street life ask for, game/streetlife.js)
    jogger: ['jogger'], tourist: ['tourist'], office: ['office'], student: ['student', 'teen'], pensioner: ['pensioner', 'elder'],
    // (round 28)
    teen: ['teen'], gym: ['gym'], staff: ['staff'], nurse: ['nurse', 'medic'], security: ['security'], delivery: ['delivery'], commuter: ['commuter'], parent: ['parent'], elder: ['elder'] };
export function pickLook(role = 'ped', where = '', rnd = Math.random) {
    let pool;
    if (ROLE[role]) pool = ROSTER.filter((e) => ROLE[role].includes(e.job) && !e.playable);
    else {
        const w = (CITY_PPL && CITY_PPL.places && CITY_PPL.places[where]) || PLACE[where] || PLACE[''];
        let total = 0;
        for (const k of Object.keys(w)) total += w[k];
        let t = rnd() * total, job = 'street';
        for (const k of Object.keys(w)) { t -= w[k]; if (t <= 0) { job = k; break; } }
        // (round 28) in the rain more people are in jackets and coats (the commuters); swimwear stays at home
        if (PEOPLE_WEATHER.rain > 0.25 && (job === 'beach' || rnd() < PEOPLE_WEATHER.rain * 0.45)) job = 'commuter';
        pool = ROSTER.filter((e) => e.job === job && !e.playable);
        // (a driver is never in a hard hat or a helmet)
        if (role === 'driver') pool = pool.filter((e) => e.hat !== 'hardhat' && e.hat !== 'helmet' && e.hat !== 'chef');
        if (!pool.length) pool = ROSTER.filter((e) => e.job === 'street' && !e.playable);
    }
    // not someone who has only just been picked, if there is anyone else (fewer twins in a street)
    let e = pool[Math.floor(rnd() * pool.length) % pool.length];
    for (let k = 0; k < 6 && RECENT.includes(e.id); k++) e = pool[Math.floor(rnd() * pool.length) % pool.length];
    RECENT.push(e.id); if (RECENT.length > 28) RECENT.shift();
    const look = role === 'ped' || role === 'driver' ? varyLook(rosterLook(e), e, rnd) : rosterLook(e);
    if (CITY_PPL && CITY_PPL.dress && (role === 'ped' || role === 'driver') && !e.playable && !R10_OWN.has(e.outfit)) cityDress(look, e, where, rnd);
    // (round 22) a number of their own for the face of whoever is met near the camera (figure.js, humans.js): the same
    // roster person met twice in a street has two faces
    if (!e.playable && !MINI) look.fseed = rnd();
    return CITY_PEOPLE.vary ? CITY_PEOPLE.vary(look, e, role, where, rnd) || look : look;
}
const RECENT = [];

// (round 19) More variety in a street without more people to build: the same person may be met in other colours.
// At spawn only (no work per frame): the clothes re-dyed from the job's own palette (and, for casual jobs, a wider
// one), now and then dyed hair on the young, and a walk of the moment (strolling, in a hurry, eyes on the phone).
// Uniforms, printed outfits and the four playable characters are never changed.
const CASUAL_TOP = [0x9a2424, 0x24488c, 0x2a6a44, 0xd8b030, 0xd86a20, 0xc8708a, 0x5a3a7a, 0x1e6a70, 0xe8e8e4, 0x15161a, 0x6c7076, 0x4a8ac0, 0xb8d8e0, 0xe0c8a0, 0x7a2a4a, 0x3a5a2a, 0xf0a0a0, 0x2a2a4a];
const CASUAL_BOTTOM = [0x15161a, 0x2e3034, 0x8a7a58, 0xd8ceb8, 0x4a5236, 0x1a2644, 0x6c7076, 0xa08460, 0x3a2a24];
const DYE_JOBS = { street: 2, tourist: 2, student: 2, jogger: 2, pensioner: 1, shop: 1, office: 1, biker: 1, farmer: 1, teen: 2, gym: 1, parent: 2, commuter: 1, elder: 1, delivery: 1 };
const FASHION_HAIR = [0xd8cfb0, 0xc0507a, 0x2a8a90, 0xc8b080, 0x6a3aa0];
const EXTRA_KINDS = ['glasses', 'shades', 'backpack', 'shoulder'];
const BAG_C = [[0x2a3a4a, 0x1a242e], [0x5a2a2a, 0x3a1a1a], [0x3a4a2a, 0x2a341e], [0x26262a, 0x18181a], [0x7a6a4a, 0x4a3e2a], [0x1a3a6a, 0x101a2a], [0x8a2a4a, 0x4a1a2a]];
// (round 28) which ordinary people get rows for glasses and bags of the moment: everyone not in a uniform or a printed set
for (const e of ROSTER) if (!e.playable && !R10_OWN.has(e.outfit) && !['police', 'medic', 'chef', 'pilot', 'builder', 'security', 'nurse'].includes(e.job) && !MINI) e.propExtra = EXTRA_KINDS.slice();
export function varyLook(look, e, rnd = Math.random) {
    if (!e || e.playable || MINI) return look;
    const J = JOBS.find((j) => j.job === e.job), k = DYE_JOBS[e.job] || 0;
    const dye = {};
    if (J && k && !R10_OWN.has(e.outfit) && rnd() < 0.75) {
        const tops = k > 1 ? J.top.concat(CASUAL_TOP) : J.top, bots = k > 1 ? J.bottom.concat(CASUAL_BOTTOM) : J.bottom;
        const t = tops[Math.floor(rnd() * tops.length) % tops.length], b = J.same ? t : bots[Math.floor(rnd() * bots.length) % bots.length];
        if (typeof t === 'number') dye.shirt = t;
        if (typeof b === 'number') dye.pants = b;
    }
    if (e.body && e.body.age < 0.35 && e.hairStyle !== 'bald' && rnd() < 0.05) dye.hair = FASHION_HAIR[Math.floor(rnd() * FASHION_HAIR.length) % FASHION_HAIR.length];
    // (round 28) glasses and bags of the moment: the shape has rows for them all (propExtra), so this costs nothing to draw
    // and the same person is met with or without them. A uniform keeps what it came with
    if (e.propExtra && rnd() < 0.7) {
        const keep = (e.props || []).filter((p) => !EXTRA_KINDS.includes(p.kind)), add = [];
        const old = e.body.age > 0.55, sunny = ['beach', 'tourist', 'gym', 'jogger', 'teen', 'parent'].includes(e.job);
        const g = rnd();
        if (g < (old ? 0.45 : 0.16)) add.push({ kind: 'glasses', c: [0x101010, [0x141414, 0x3a2412, 0x5a5a60, 0x6a3a2a][Math.floor(rnd() * 4) % 4], 0x0a0a0c] });
        else if (g < (old ? 0.5 : sunny ? 0.45 : 0.26)) add.push({ kind: 'shades', c: [0x101010, [0x141414, 0x2a2a30, 0x6a5a3a][Math.floor(rnd() * 3) % 3], 0x0a0a0c] });
        const b = rnd(), bagP = e.job === 'teen' || e.job === 'student' ? 0.8 : e.job === 'commuter' || e.job === 'office' ? 0.45 : 0.25;
        if (b < bagP && !e.hat) add.push({ kind: e.job === 'teen' || e.job === 'student' || e.job === 'delivery' || rnd() < 0.35 ? 'backpack' : 'shoulder', c: BAG_C[Math.floor(rnd() * BAG_C.length) % BAG_C.length] });
        dye.props = keep.concat(add);
    }
    if (Object.keys(dye).length) look.dye = dye;
    const r = rnd();
    if (e.gait && r < 0.45) {
        const g = { ...e.gait };
        if (r < 0.15) { g.cadence *= 0.92; g.stride *= 0.95; g.arms *= 0.8; }                       // strolling
        else if (r < 0.3) { g.cadence *= 1.07; g.stride *= 1.06; g.lean += 0.03; g.arms *= 1.1; }   // in a hurry
        else { g.stoop += 0.08; g.arms *= 0.55; g.cadence *= 0.95; }                                  // eyes on the phone
        look.gait = g;
    }
    return look;
}

const lum = (hex) => (((hex >> 16) & 255) * 0.3 + ((hex >> 8) & 255) * 0.55 + (hex & 255) * 0.15) / 255;
const SKIN_LUM = [0.86, 0.86, 0.86, 0.86, 0.8, 0.8, 0.36, 0.36, 0.84, 0.84, 0.36, 0.36, 0.84, 0.84, 0.36, 0.36];
// Which person an old-style look becomes. Returns { entry, over } where over holds the
// colours the look insists on (shirt, pants, hair, shoes).
export function resolveLook(look = {}) {
    const id = look.id || look.roster;
    if (id && BY_ID.has(id)) {
        // a playable character: what they have on is in look.style (game/style.js); an older
        // look says the cut (look.outfit, an OUTFITS id) and its colours (shirt, pants, shoes).
        // Hair, face and skin are their own.
        const e = BY_ID.get(id);
        const over = {};
        if (!e.playable) return { entry: e, over: look.dye ? { ...look.dye } : over };      // (round 19: re-dyed at spawn, varyLook)
        if (look.style && typeof look.style === 'object') return { entry: e, over, style: look.style };
        for (const k of ['shirt', 'pants', 'shoes']) if (typeof look[k] === 'number') over[k] = look[k];
        return { entry: e, over, style: { mesh: legacyMesh(e, look.outfit) || e.own.outfit, plain: true, leg: look.shorts ? 0.42 : 0 } };
    }
    const over = {};
    for (const k of ['shirt', 'pants', 'hair', 'shoes']) if (typeof look[k] === 'number') over[k] = look[k];
    // a steady pseudo-random number from the look, so equal looks give the same person
    let h = 2166136261;
    for (const k of ['skin', 'shirt', 'pants', 'hair', 'height', 'width']) h = Math.imul(h ^ Math.round((look[k] || 0) * 1000), 16777619);
    const r = rng(h >>> 0);
    const wantF = look.female ?? r() < 0.48, sl = typeof look.skin === 'number' ? lum(look.skin) : null, heavy = look.build !== undefined ? (look.build - 0.86) / 0.44 : null;
    const cop = look.hairStyle === 4 && (look.shirt === undefined || lum(look.shirt) < 0.25);
    let best = null, bs = 1e9;
    for (const e of ROSTER) {
        if (e.playable) continue;
        if (cop !== (e.job === 'police')) continue;
        let s = r() * 0.9;
        if (e.female !== wantF) s += 10;
        if (sl !== null) s += Math.abs(SKIN_LUM[e.skin] * (e.tone[0] + e.tone[1]) / 2 - sl) * 4;
        if (heavy !== null) s += Math.abs(e.body.weight - (0.3 + heavy * 0.5)) * 2;
        if (look.hairStyle === 2 && e.hairStyle !== 'bald') s += 1.5;
        if (look.hairStyle === 1 && !['long', 'ponytail', 'bob', 'braids', 'bun'].includes(e.hairStyle)) s += 0.8;
        if (look.hairStyle >= 3 && !e.hat) s += 0.8;
        if (look.shorts !== undefined && !!look.shorts !== (e.outfit === 'female_casualsuit02')) s += 0.5;
        if (look.sleeves !== undefined && !!look.sleeves !== !!SLEEVE[e.outfit]) s += 0.6;
        if (!cop && ['medic', 'chef', 'pilot', 'builder'].includes(e.job)) s += 1.2;      // uniforms only when asked for
        if (s < bs) { bs = s; best = e; }
    }
    return { entry: best || ROSTER[4], over };
}
