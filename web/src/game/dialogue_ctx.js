// What the game looks at to choose a line: the weather, the hour, the district, and what the
// player is doing (dialogue.js and audio/deck.js: the tags p, d, w, h, f). Called when
// someone is about to speak (a few times a minute), never per frame.

import { DISTRICTS } from '../world/plan.js';
import { partOfDay } from './dialogue.js';

const WEATHER = { drizzle: 'rain', rain: 'rain', storm: 'storm', hail: 'storm', snow: 'snow', sleet: 'snow', fog: 'fog', mist: 'fog', hazy: 'hazy' };

export function weatherOf(game) {
    const w = game.world && game.world.weather;
    if (!w) return 'clear';
    return WEATHER[w.kind] || 'clear';
}
export function districtKind(game, x, z) {
    try {
        const id = game.world.plan.districtNear(x, z), d = DISTRICTS[id];
        return d ? d.kind : undefined;
    } catch (e) { return undefined; }
}

// What the player is doing, as flags: fast (a car at speed), gun (one in hand), wanted, taxi, mask, car, big (rich).
export function doingOf(game) {
    const f = [];
    const v = game.mode === 'drive' ? game.vehicle : null;
    if (v) {
        f.push('car');
        if ((v.speed || 0) > 21) f.push('fast');
        try { if (game.jobs && game.jobs.jobOf && game.jobs.jobOf(v) === 'taxi') f.push('taxi'); } catch (e) { /* no jobs */ }
    }
    const W = game.weapons;
    if (W && game.mode === 'foot' && (W.aim > 0.3 || W.raise > 0.5)) f.push('gun');
    if (game.police && game.police.wanted > 0) f.push('wanted');
    try { const st = game.style; if (st && st.cur && st.cur.worn && st.cur.worn.mask) f.push('mask'); } catch (e) { /* no style */ }
    return f;
}

// The moment, for a speaker at (x, z): persona p is given by the caller
export function momentOf(game, o = {}) {
    const P = o.x !== undefined ? o : game.playerPos();
    const m = { w: weatherOf(game), h: partOfDay(game.hour), d: districtKind(game, P.x, P.z), f: doingOf(game) };
    if (o.p) m.p = o.p;
    if (o.f) for (const k of o.f) m.f.push(k);
    return m;
}
