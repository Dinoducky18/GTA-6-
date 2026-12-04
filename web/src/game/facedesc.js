// A FACE IN PLAIN WORDS (round 22). A person's face is described by a few readable numbers, most of them from -1
// to 1 with 0 the average, and this file turns the description into what the figure is built from: the head
// mesh's own shape controls (the people pack's targets, humanpack.js detailTargets) and what is drawn on the skin
// (lines of age, freckles, a scar and where it is, which eyebrows, which eyes).
//
//   person.face = {
//     shape        'oval' | 'round' | 'square' | 'long' | 'heart' | 'diamond' | 'pear'      the outline of the head
//     jaw          narrow -1 .. wide, angular 1          chin         receding -1 .. strong 1
//     chinWidth    pointed -1 .. broad 1                  cleft        0 .. 1 a dimple in the chin
//     cheekbones   flat -1 .. high and marked 1           cheeks       hollow -1 .. full 1
//     brow         open and high -1 .. low and heavy 1    browTilt     outer ends up -1 .. inner ends up 1 (worried)
//     forehead     low -1 .. high 1                       temples      narrow -1 .. wide 1
//     noseLength   short -1 .. long 1                     noseWidth    narrow -1 .. broad 1
//     noseBridge   scooped -1 .. a bump on it 1           noseTip      turned down -1 .. turned up 1
//     noseSize     small, flat -1 .. large 1              noseBent     0 .. 1 (once broken; -1 .. 0 the other way)
//     eyeSpacing   close -1 .. wide apart 1               eyeSize      small -1 .. large 1
//     eyeShape     outer corners down -1 .. up 1          eyeLids      open -1 .. hooded 1
//     eyeDepth     prominent -1 .. deep-set 1             eyeBags      0 .. 1
//     lips         thin -1 .. full 1                      mouthWidth   small -1 .. wide 1
//     mouthCorners down -1 .. up 1                        cupid        flat -1 .. a marked bow 1
//     ears         small -1 .. large 1                    earsOut      flat -1 .. sticking out 1
//     lobes        small -1 .. long 1                     neck         thin -1 .. thick 1
//     headWidth    narrow -1 .. wide 1                    fat          gaunt -1 .. fleshy 1
//     doubleChin   0 .. 1                                 asym         0 .. 1 how lopsided (which way: by the seed)
//     ageLines     0 .. 1 (left out: from the body's age) freckles     0 .. 1
//     scar         'none' | 'brow' | 'cheek' | 'chin' | 'lip' | 'jaw'
//     eyebrows     'fine' | 'soft' | 'full' | 'heavy'     eyes         'brown' | 'blue' | 'green' | 'grey'
//   }
//
// Anything left out is the average, nudged a little by the person's own seed, so that two people described the
// same way still do not have the same face. A key with a hyphen in it ('nose-hump') is one of the pack's own
// controls and is passed through as it is (Las Vegas's four were written that way).
//
// The same description is drawn from a seed for anyone (faceFromSeed), and FACE_AXES are the few directions a
// face is moved in for the ordinary people near the camera (humans.js: no new shape is built for them).
//
// Plain data and arithmetic: nothing here touches the browser, so node.js runs it for the tests.

const c1 = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);
const rngOf = (seed) => { let a = (Math.floor(seed * 4294967296) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const SHAPE = { oval: 'head-oval', round: 'head-round', square: 'head-square', long: 'head-rectangular', heart: 'head-invertedtriangular', diamond: 'head-diamond', pear: 'head-triangular' };
// each readable number and the controls it moves: [control, how much at 1]
const MAP = {
    jaw: [['chin-bones', 0.85], ['chin-jaw-drop', 0.25], ['chin-width', 0.25]],
    chin: [['chin-prominent', 0.8], ['chin-height', 0.35], ['chin-prognathism', 0.15]],
    chinWidth: [['chin-width', 0.8]],
    cleft: [['chin-cleft', 0.9]],
    cheekbones: [['cheek-bones', 0.9], ['cheek-trans', 0.25]],
    cheeks: [['cheek-volume', 0.7], ['cheek-inner', 0.45]],
    brow: [['eyebrows-trans', -0.75], ['forehead-nubian', -0.35], ['eye-push2', -0.3]],
    browTilt: [['eyebrows-angle', 0.8]],
    forehead: [['forehead-scale-vert', 0.8]],
    temples: [['forehead-temple', 0.8]],
    noseLength: [['nose-scale-vert', 0.85], ['nose-base', -0.3]],
    noseWidth: [['nose-scale-horiz', 0.7], ['nose-nostrils-width', 0.55], ['nose-flaring', 0.35], ['nose-width2', 0.4]],
    noseBridge: [['nose-hump', 0.85], ['nose-curve', 0.5]],
    noseTip: [['nose-point', 0.8], ['nose-nostrils-angle', 0.3]],
    noseSize: [['nose-scale-depth', 0.7], ['nose-volume', 0.6], ['nose-point-width', 0.3]],
    noseBent: [['asym-nose-1', 0.7], ['nose-septumangle', 0.35]],
    eyeSpacing: [['eye-trans', 0.8]],
    eyeSize: [['eye-scale', 0.75]],
    eyeShape: [['eye-corner2', 0.8], ['eye-corner1', -0.3]],
    eyeLids: [['eye-eyefold', 0.8], ['eye-height3', -0.3]],
    eyeDepth: [['eye-push1', -0.6], ['eye-push2', -0.5]],
    eyeBags: [['eye-bag', 0.9]],
    lips: [['mouth-upperlip-volume', 0.75], ['mouth-lowerlip-volume', 0.85], ['mouth-scale-vert', 0.3]],
    mouthWidth: [['mouth-scale-horiz', 0.85]],
    mouthCorners: [['mouth-angles', 0.8]],
    cupid: [['mouth-cupidsbow', 0.8], ['mouth-philtrum-volume', 0.4]],
    ears: [['ear-scale', 0.8]],
    earsOut: [['ear-wing', 0.85]],
    lobes: [['ear-lobe', 0.8]],
    neck: [['neck-scale-horiz', 0.75], ['neck-scale-depth', 0.5]],
    headWidth: [['head-scale-horiz', 0.5]],
    fat: [['head-fat', 0.7], ['cheek-volume', 0.25]],
    doubleChin: [['neck-double', 0.9]],
};
export const FACE_KEYS = Object.keys(MAP);
const BROWS = { fine: 0, soft: 1, full: 2, heavy: 3 }, EYES = { brown: 0, blue: 1, green: 2, grey: 3 };
export const FACE_SCARS = ['none', 'jaw', 'brow', 'cheek', 'chin', 'lip'];      // (1, 'jaw': the scar the game always had, on jaw or cheek by the seed)

// The controls and the skin's marks of a description. o: { female, age (0 young adult .. 1 old), seed (0 .. 1) }.
// Returns { sliders, lines, freckles, scar (an index of FACE_SCARS), brow (0..3 or undefined), eye (0..3 or undefined) }.
export function faceFrom(desc = {}, o = {}) {
    const r = rngOf((o.seed ?? 0.5) % 1), g = () => (r() + r() + r()) / 1.5 - 1, age = o.age ?? 0.2;
    const sl = {};
    const add = (k, v) => { if (v) sl[k] = c1((sl[k] || 0) + v); };
    // (written only in the pack's own controls: taken as it is, with nothing added)
    const keys = Object.keys(desc), raw = keys.some((k) => k.indexOf('-') > 0) && !keys.some((k) => MAP[k] || k === 'shape');
    if (raw) {
        for (const k of keys) if (k.indexOf('-') > 0 && typeof desc[k] === 'number') sl[k] = desc[k];
        const lines0 = c1(typeof desc.ageLines === 'number' ? desc.ageLines : Math.max(0, (age - 0.22) * 1.25));
        return { sliders: sl, lines: Math.max(0, lines0), freckles: typeof desc.freckles === 'number' ? Math.max(0, desc.freckles) : undefined, scar: desc.scar === true ? 1 : Math.max(0, FACE_SCARS.indexOf(desc.scar || 'none')), brow: BROWS[desc.eyebrows], eye: EYES[desc.eyes] };
    }
    add(SHAPE[desc.shape] || SHAPE.oval, desc.shape ? 0.62 : 0.4);
    for (const k of FACE_KEYS) {
        // (what the description does not say is the average, a little off it by the person's own number)
        const v = typeof desc[k] === 'number' ? desc[k] : g() * 0.22;
        if (!v) continue;
        for (const [name, w] of MAP[k]) add(name, v * w);
    }
    // lopsidedness: every face has a little
    const as = typeof desc.asym === 'number' ? desc.asym : 0.25;
    for (const name of ['asym-jaw-1', 'asym-eye-1', 'asym-mouth-1', 'asym-brown-1', 'asym-cheek-1']) add(name, g() * 0.45 * as);
    if (typeof desc.noseBent !== 'number') add('asym-nose-1', g() * 0.3 * as);
    // lines of age: in the shape (the folds by the mouth, the bags) and on the skin
    const lines = c1(typeof desc.ageLines === 'number' ? desc.ageLines : Math.max(0, (age - 0.22) * 1.25));
    add('mouth-laugh-lines', lines * 0.7); add('eye-bag', lines * 0.35);
    sl['head-age'] = Math.max(-0.06, (age - 0.3) * 0.8);
    // the pack's own controls, as written
    for (const k of Object.keys(desc)) if (k.indexOf('-') > 0 && typeof desc[k] === 'number') sl[k] = desc[k];
    for (const k of Object.keys(sl)) { sl[k] = Math.round(sl[k] * 1000) / 1000; if (Math.abs(sl[k]) < 0.02) delete sl[k]; }
    const scar = desc.scar === true ? 1 : Math.max(0, FACE_SCARS.indexOf(desc.scar || 'none'));
    return { sliders: sl, lines: Math.max(0, lines), freckles: typeof desc.freckles === 'number' ? Math.max(0, desc.freckles) : undefined, scar, brow: BROWS[desc.eyebrows], eye: EYES[desc.eyes] };
}

// A description drawn from a number: what a stranger looks like. A few features are strong, the rest near the average
// (that is what makes a face), by sex and age.
export function faceFromSeed(seed, o = {}) {
    const r = rngOf(seed % 1), g = () => (r() + r() + r()) / 1.5 - 1;
    const d = { shape: Object.keys(SHAPE)[Math.floor(r() * 7) % 7] };
    for (const k of FACE_KEYS) d[k] = g() * 0.45;
    for (let n = 0; n < 4; n++) { const k = FACE_KEYS[Math.floor(r() * FACE_KEYS.length) % FACE_KEYS.length]; d[k] = c1(g() * 1.3); }
    d.cleft = Math.max(0, d.cleft) * (o.female ? 0.3 : 1); d.eyeBags = Math.max(0, d.eyeBags + (o.age || 0) * 0.5); d.doubleChin = Math.max(0, d.doubleChin - 0.1); d.noseBent = d.noseBent * 0.4;
    if (o.female) { d.jaw -= 0.15; d.brow -= 0.2; d.lips += 0.15; }
    d.asym = 0.2 + r() * 0.5;
    d.eyebrows = Object.keys(BROWS)[Math.floor(r() * 4) % 4];
    return d;
}

// The directions a face is moved in for an ordinary person near the camera (humans.js): each is a small set of
// the pack's controls moved together. A person's amounts come from their own number in the vertex shader, so the
// same roster person met twice in a street has two faces, with no shape built and nothing sent per person.
export const FACE_AXES = [
    { 'chin-bones': 0.4, 'chin-width': 0.3, 'cheek-volume': 0.3 },                                                 // the jaw and the width of the face
    { 'nose-scale-vert': 0.6, 'nose-hump': 0.5, 'nose-scale-depth': 0.35, 'nose-point': -0.3 },                      // the nose's length and bridge
    { 'nose-scale-horiz': 0.6, 'nose-nostrils-width': 0.5, 'nose-flaring': 0.3, 'mouth-scale-horiz': 0.3 },           // the nose's and the mouth's width
    { 'eye-trans': 0.55, 'eye-scale': 0.4, 'eye-corner2': 0.5, 'eyebrows-trans': 0.4 },                              // the eyes: apart, size, tilt; the brows' height
    { 'mouth-upperlip-volume': 0.6, 'mouth-lowerlip-volume': 0.65, 'chin-prominent': 0.4, 'chin-height': 0.3 },       // the lips and the chin
    { 'cheek-bones': 0.7, 'eyebrows-angle': 0.4, 'cheek-inner': 0.4, 'chin-cleft': 0.3 },                             // cheekbones, the set of the brows
    // (the top and back of the head, the ears and the hairline are left alone: hair, hats and glasses sit on them)
];
export const FACE_AXIS_AMP = 0.65;      // how far along an axis a person may be (their number gives -1 .. 1 of this)

// how far apart two faces are: the root of the mean square difference of their controls (0: the same face)
export function faceDistance(a, b) {
    let s = 0, n = 0;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (/^(torso|upperarm|stomach|head-age)/.test(k)) continue; const d = (a[k] || 0) - (b[k] || 0); s += d * d; n++; }
    return n ? Math.sqrt(s / n) : 0;
}
