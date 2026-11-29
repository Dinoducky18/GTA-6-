// (round 11) What a place sounds like. Every district of the map has a kind (plan.js:
// downtown, beach, glades, key, deco ...); here each kind gets a sound profile, and the
// hour of the day shapes it (cicadas in the afternoon heat, frogs after dark, the dawn
// chorus in the swamp, music from the bars late in the evening). ambience.js reads the
// profile of where the listener stands a few times a second and moves every bed towards it
// slowly, so that walking or driving from one place into the next is a crossfade, never a cut.
//
// Fields (0..1): urban (the city's roar and wash), nature (wind in the trees), insects (the
// buzz of cicadas by day), frogs (a chorus after dark), birds (swamp and shore birds by day,
// most at dawn), water (lapping at a quay or a mangrove edge), boats (outboards passing
// offshore), gulls, wind (open ground and the beach), music (bars, clubs and car stereos),
// chatter (people talking: the base for a busy street; the people nearby add to it,
// crowd.js), industry (the hum and clank of docks and works).

import { DISTRICTS } from '../world/plan.js';

const P = (o) => ({ urban: 0, nature: 0, insects: 0, frogs: 0, birds: 0, water: 0, boats: 0, gulls: 0, wind: 0, music: 0, chatter: 0, industry: 0, ...o });
export const PLACE_KINDS = {
    city: P({ urban: 1, chatter: 0.5, music: 0.25 }),
    old: P({ urban: 0.7, chatter: 0.7, music: 0.55, birds: 0.1 }),
    docks: P({ urban: 0.7, industry: 1, gulls: 0.6, water: 0.5, boats: 0.3 }),
    industry: P({ urban: 0.6, industry: 1 }),
    beach: P({ urban: 0.5, gulls: 1, wind: 0.7, chatter: 0.45, music: 0.35 }),
    deco: P({ urban: 0.6, gulls: 0.7, wind: 0.5, chatter: 0.7, music: 0.8 }),
    marina: P({ urban: 0.3, water: 1, boats: 0.8, gulls: 0.6, music: 0.3, chatter: 0.25 }),
    suburb: P({ urban: 0.3, nature: 0.3, birds: 0.25, insects: 0.3 }),
    country: P({ urban: 0.05, nature: 0.7, insects: 0.6, birds: 0.45, wind: 0.3 }),
    forest: P({ urban: 0, nature: 1, insects: 0.45, birds: 0.6 }),
    airport: P({ urban: 0.45, wind: 0.4, industry: 0.3 }),
    swamp: P({ urban: 0, nature: 0.5, insects: 1, frogs: 1, birds: 1, water: 0.4, boats: 0.2 }),
    mangrove: P({ urban: 0, nature: 0.4, insects: 0.8, frogs: 0.7, birds: 0.9, water: 0.9, boats: 0.3, gulls: 0.3 }),
    key: P({ urban: 0.1, water: 0.8, boats: 0.8, gulls: 0.7, wind: 0.55, insects: 0.3, birds: 0.3 }),
    keytown: P({ urban: 0.4, water: 0.6, boats: 0.6, gulls: 0.6, wind: 0.4, music: 0.7, chatter: 0.6 }),
};
const KIND_OF = {
    downtown: 'city', midtown: 'city', towers: 'city', blocks: 'city', civic: 'city',
    old: 'old', docks: 'docks', port: 'docks', industry: 'industry', foundry: 'industry', quarry: 'industry',
    beach: 'beach', deco: 'deco', marina: 'marina',
    villas: 'suburb', suburb: 'suburb', village: 'suburb', golf: 'suburb',
    ridge: 'forest', forest: 'forest', woods: 'forest', farm: 'country', town: 'country',
    airfield: 'airport', airport: 'airport',
    glades: 'swamp', cypress: 'swamp', mangrove: 'mangrove',
    key: 'key', keytown: 'keytown',
};

// The place kind of a district id (a name of PLACE_KINDS).
export function placeKind(d) {
    const D = DISTRICTS[d];
    if (!D) return 'suburb';
    return KIND_OF[D.kind] || (D.swamp ? 'swamp' : D.keys ? 'key' : 'suburb');
}

// How much each layer is heard at an hour of the day (0..24).
export function hourCurves(h) {
    const bump = (c, w) => { let d = Math.abs(h - c); if (d > 12) d = 24 - d; return Math.exp(-(d * d) / (w * w)); };
    const night = h < 5 || h > 22.5 ? 1 : h < 6.5 ? (6.5 - h) / 1.5 : h > 21 ? (h - 21) / 1.5 : 0;
    return {
        night,
        insects: Math.max(0, Math.min(1, bump(14.5, 3.6) * 1.15)),            // the heat of the afternoon
        frogs: Math.min(1, bump(22, 3.2) + 0.6 * bump(2, 3)),                   // from dusk, through the night
        birds: Math.min(1, 1.0 * bump(6.8, 1.4) + 0.45 * bump(12, 4) + 0.5 * bump(18.6, 1.2)),   // the dawn chorus, the day, the evening
        music: Math.min(1, 0.35 + 0.65 * bump(23, 3)),                          // the bars fill up after dark
        chatter: Math.max(0.15, Math.min(1, 1 - 0.85 * bump(4, 2.5))),          // quiet only in the small hours
        gulls: 1 - 0.85 * night,
        urban: 1 - 0.55 * night,
    };
}

// The profile of district d at hour h, with the Miami quarter's own life (it is the busy,
// late part of the map: more music and talk). Writes into out (reused) and returns it.
export function placeProfile(d, h, out = {}) {
    const base = PLACE_KINDS[placeKind(d)], c = hourCurves(h), D = DISTRICTS[d];
    const miami = D && D.miami ? 1 : 0;
    out.kind = placeKind(d);
    out.urban = base.urban * c.urban;
    out.nature = base.nature;
    out.insects = base.insects * c.insects;
    out.frogs = base.frogs * c.frogs;
    out.birds = base.birds * c.birds;
    out.water = base.water;
    out.boats = base.boats * (1 - 0.7 * c.night);
    out.gulls = base.gulls * c.gulls;
    out.wind = base.wind;
    out.music = Math.min(1, (base.music + 0.25 * miami) * c.music);
    out.chatter = Math.min(1, (base.chatter + 0.2 * miami) * c.chatter);
    out.industry = base.industry * (1 - 0.6 * c.night);
    out.night = c.night;
    return out;
}
