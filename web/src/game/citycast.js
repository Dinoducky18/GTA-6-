// A city's four as people (round 21). The game keeps each of its four playable characters as a person of its
// own (game/humanroster.js: body, face, skin, hair, voice) with the clothes they start in (game/styledata.js
// STARTING). A city's cast takes the Miami four's places in order (game/roster.js), so a cast entry that
// carries `person` makes the person in its place over into the city's character:
//   person: { height, body: { age 0 (twenty) .. 1 (old), muscle, weight, race: [european, asian, african] shares },
//             tone: [r, g, b] the skin's tint, hairStyle ('short', 'long', 'ponytail', 'bob', 'fringe', 'bald'), hairColor,
//             browColor, brow, beard ('none', 'moustache', 'shortbeard'), stubble 0..1, scar, tattoo, voice (pitch,
//             1 = as the place's own voice), wear: { top, legs, shoes, hat, glasses, bag, mask, gloves } (ids of styledata.js) }
// The sex is the place's (the first and third are women, the second and fourth men). An entry without `person`
// is left alone: a city may make its four over in its own folder instead (as Los Angeles, Atlanta and Las Vegas do).
// Runs once, when this module is read (game/roster.js imports it), before any figure is made. Miami: nothing.
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
import { rosterEntry } from './humanroster.js';
import { STARTING } from './styledata.js';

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
        if (e.face && f.body && f.body.age !== undefined) e.face['head-age'] = Math.max(0, f.body.age - 0.25);
        if (e.own) Object.assign(e.own, { hairStyle: e.hairStyle, hairColor: e.hairColor, browColor: e.browColor, brow: e.brow, beard: e.beard, stubble: e.stubble, hat: null, props: [] });
    }
    if (f.wear && STARTING[i]) STARTING[i] = { top: null, legs: null, shoes: null, hat: null, glasses: null, bag: null, mask: null, gloves: null, ...f.wear };
});
