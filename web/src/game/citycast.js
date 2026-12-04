// A city's four as people (round 21). The game keeps each of its four playable characters as a person of its
// own (game/humanroster.js: body, face, skin, hair, voice) with the clothes they start in (game/styledata.js
// STARTING). A city's cast takes the Miami four's places in order (game/roster.js), so a cast entry that
// carries `person` makes the person in its place over into the city's character:
//   person: { height, body: { age 0 (twenty) .. 1 (old), muscle, weight, race: [european, asian, african] shares },
//             tone: [r, g, b] the skin's tint, hairStyle ('short', 'long', 'ponytail', 'bob', 'fringe', 'bald'), hairColor,
//             browColor, brow, beard ('none', 'moustache', 'shortbeard'), stubble 0..1, scar, tattoo, voice (pitch,
//             1 = as the place's own voice), wear: { top, legs, shoes, hat, glasses, bag, mask, gloves } (ids of styledata.js) }
// The sex is the place's (the first and third are women, the second and fourth men). An entry without `person`
// is left alone: a city may make its four over in its own folder instead (round 22: all four cities now use `person`;
// Los Angeles's and Las Vegas's own code still runs after this and finds the work done).
// Runs once, when this module is read (game/roster.js imports it), before any figure is made. Miami: nothing.
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import { rosterEntry } from './humanroster.js';
import { STARTING } from './styledata.js';
import { faceFrom } from './facedesc.js';

// a person's own number from their id: the same every time (the small differences of a face come from it)
export function idSeed(id) { let h = 2166136261; for (let i = 0; i < String(id).length; i++) h = Math.imul(h ^ String(id).charCodeAt(i), 16777619); return ((h >>> 0) % 100000) / 100000; }
// (round 22) A face of their own: `person.face` (game/facedesc.js: jaw, cheekbones, brow, nose, eyes, lips, ears, chin,
// lines, freckles, a scar, eyebrows) shapes the head and what is drawn on the skin. Without one the face still is
// their own: the average, moved a little by the person's id. The body's own controls follow the build.
export function applyFace(e, f, id) {
    const F = faceFrom(f.face || {}, { female: e.female, age: e.body.age, seed: idSeed(id) });
    const face = { ...F.sliders };
    if (!e.female) { face['torso-vshape'] = (e.body.muscle - 0.4) * 0.8; face['upperarm-muscle'] = (e.body.muscle - 0.5) * 0.6; }
    face['stomach-tone'] = -(e.body.weight - 0.5) * 1.2;
    e.face = face;
    e.faceLines = F.lines;
    if (F.freckles !== undefined) e.freckles = F.freckles; else if (f.freckles !== undefined) e.freckles = f.freckles; else e.freckles = 0;
    if (F.scar) { e.scar = true; e.scarAt = F.scar; } else e.scarAt = e.scar ? 1 : 0;
    if (F.brow !== undefined) { e.brow = F.brow; if (e.own) e.own.brow = F.brow; }
    if (F.eye !== undefined) e.eye = F.eye; else if (f.eye !== undefined) e.eye = f.eye;
    e.seed = idSeed(id);      // (their own moles, blotches and the side a scar is on: not those of the Miami character whose place they take)
    e.faceOwn = true;
}

const SLOTS = ['mara', 'dez', 'lena', 'tomas'];
if (CITYMAP) (CITY_DEF.cast || []).forEach((c, i) => {
    const f = c && c.person; if (!f || i >= SLOTS.length) return;
    const e = rosterEntry(SLOTS[i]);
    if (e) {
        if (f.height) e.height = f.height;
        if (f.body) Object.assign(e.body, f.body);
        if (f.tone) e.tone = f.tone;
        for (const k of ['hairStyle', 'hairColor', 'browColor', 'brow', 'beard', 'stubble', 'voice']) if (f[k] !== undefined) e[k] = f[k];
        e.scar = !!f.scar; e.tattoo = !!f.tattoo; e.hat = null; e.glasses = !!(f.wear && f.wear.glasses); e.props = [];
        e.name = c.name;
        applyFace(e, f, c.id || SLOTS[i]);
        if (e.own) Object.assign(e.own, { hairStyle: e.hairStyle, hairColor: e.hairColor, browColor: e.browColor, brow: e.brow, beard: e.beard, stubble: e.stubble, hat: null, props: [] });
    }
    if (f.wear && STARTING[i]) STARTING[i] = { top: null, legs: null, shoes: null, hat: null, glasses: null, bag: null, mask: null, gloves: null, ...f.wear };
});
