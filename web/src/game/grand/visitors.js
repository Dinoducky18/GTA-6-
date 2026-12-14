// The twenty-four of the grand heists (round 23f): the four playable characters of each of the six cities.
//
// In any city the game is played in, its own four are the roster's (game/roster.js: the player and the three others,
// switched to as always). The twenty others come from the other cities and are drawn as people of their own: each gets
// a shape of the people's roster (humanroster.js addShape), made from the playable person of the same place in the four
// (humanroster.js PRISTINE) with their own face, body, hair and colours from their city's cast (data/cities/<id>.js
// `person`, `look`), the way citycast.js makes a city's four. Done once while the game loads, before any figure is made.
//
//   EVERYONE                 [{ key, city, slot, name, short, skills, look, home }] all twenty-four
//   visitorsHere()           the twenty who are not this city's own four
//   lookFor(person)          the look a figure of that person is made from

import { CITIES, CITY } from '../../data/cities/index.js';
import { PRISTINE, addShape, rosterLook } from '../humanroster.js';
import { MIAMI_CAST } from '../roster.js';
import { applyFace } from '../citycast.js';

const SLOTS = ['mara', 'dez', 'lena', 'tomas'];
export const CITY_ORDER = ['miami', 'newyork', 'atlanta', 'losangeles', 'lasvegas', 'houston', 'chicago', 'sanfrancisco', 'neworleans', 'seattle'];
export const CITY_LABEL = { miami: 'Miami', newyork: 'New York', atlanta: 'Atlanta', losangeles: 'Los Angeles', lasvegas: 'Las Vegas', houston: 'Houston', chicago: 'Chicago', sanfrancisco: 'San Francisco', neworleans: 'New Orleans', seattle: 'Seattle' };
const HERE = CITY || 'miami';

function castOf(city) {
    if (city === 'miami') return MIAMI_CAST;
    const c = CITIES[city];
    return c && Array.isArray(c.cast) && c.cast.length >= 4 ? c.cast : null;
}

// A shape for a person of another city's four (their own face and body on the playable person of their place).
function makeShape(city, slot, c) {
    const base = PRISTINE.get(SLOTS[slot]);
    if (!base) return null;
    const e = structuredClone(base);
    e.id = `gv_${city}_${slot}`;
    e.playable = false;
    delete e.wearable; delete e.shoesAll; delete e.propsAll;
    e.name = c.name;
    const f = city === 'miami' ? null : c.person;
    if (f) {
        if (f.height) e.height = f.height;
        if (f.body) e.body = { ...e.body, ...f.body };
        if (f.tone) e.tone = f.tone;
        for (const k of ['hairStyle', 'hairColor', 'browColor', 'brow', 'beard', 'stubble', 'voice']) if (f[k] !== undefined) e[k] = f[k];
        e.scar = !!f.scar; e.tattoo = !!f.tattoo; e.hat = null; e.glasses = !!(f.wear && f.wear.glasses); e.props = [];
        try { applyFace(e, f, c.id || e.id); } catch (err) { /* the face of the place */ }
    }
    if (c.look) { if (typeof c.look.shirt === 'number') e.top = c.look.shirt; if (typeof c.look.pants === 'number') e.bottom = c.look.pants; }
    if (e.own) e.own = { ...e.own, top: e.top, bottom: e.bottom, hairStyle: e.hairStyle, hairColor: e.hairColor, beard: e.beard, hat: e.hat, props: (e.props || []).slice() };
    return addShape(e);
}

export const EVERYONE = [];
for (const city of CITY_ORDER) {
    const cast = castOf(city);
    if (!cast) continue;
    for (let slot = 0; slot < 4; slot++) {
        const c = cast[slot];
        if (!c) continue;
        const home = city === HERE;
        let shape = null;
        if (!home) { try { shape = makeShape(city, slot, c); } catch (err) { shape = null; } }
        EVERYONE.push({
            key: `${city}:${slot}`, city, slot, home,
            name: c.name, short: c.short || String(c.name).split(' ')[0],
            skills: { driving: 0.5, shooting: 0.5, stealth: 0.5, strength: 0.5, ...(c.skills || {}) },
            female: slot === 0 || slot === 2,
            shape: shape ? shape.id : null,
            // the look a figure is made from: the shape when there is one, else the cast's colours
            look: shape ? { ...rosterLook(shape), id: shape.id } : { ...(c.look || {}), id: undefined },
        });
    }
}
export const visitorsHere = () => EVERYONE.filter((p) => !p.home);
export const homeFour = () => EVERYONE.filter((p) => p.home);
export const lookFor = (p) => p.look;
