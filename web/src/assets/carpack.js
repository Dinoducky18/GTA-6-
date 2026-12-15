// Round 31 (integration): the car bodies the Full edition's Content pack carries (cars/<id>.glb, web/tools/packs/content.mjs).
//
// They are the CC BY 4.0 / CC0 car models of web/assets/cars/ that the page does not embed (embed.json): up to round 30 they
// came in the older HD texture pack (assets/hdpack.js readCars); with round 29's halves 1 and 2 merged that pack would pass
// its size limit, so they ship in the Content pack instead (once: build.mjs leaves them out of the older pack unless
// --hd-pack-cars). Each file is read through packs.js (its SHA-256 checked there), then given to the same reader the
// embedded cars use (vehicles/carglb.js loadCarModels), which keeps only ids of the game's own catalogue and the credit
// carried in each file. A car an embedded or older-pack model already gives is not read again.
// Data only: glTF models, nothing in them is run. Without the pack (or in an edition whose pack has no cars/): nothing.
import { hasPack, packFile, packPaths } from './packs.js';
import { loadCarModels, hasGlb } from '../vehicles/carglb.js';

const CAR_RE = /^cars\/([a-z0-9_]{1,40})\.glb$/;
export const CARPACK = { on: false, cars: 0, refused: 0, ms: 0 };
if (typeof window !== 'undefined') window.__NH_CARPACK = CARPACK;

export async function carPackStart() {
    if (!hasPack('content')) return 0;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const src = {};
    for (const p of packPaths('content')) {
        const m = CAR_RE.exec(p);
        if (!m || hasGlb(m[1])) continue;
        const b = await packFile('content', p);
        if (b) src[m[1]] = b; else CARPACK.refused++;
    }
    const ids = Object.keys(src);
    if (ids.length) {
        const before = ids.filter((id) => hasGlb(id)).length;
        try { await loadCarModels(src); } catch (e) { console.warn('content pack: the car models could not be read', e); }
        CARPACK.cars = ids.filter((id) => hasGlb(id)).length - before;
        CARPACK.on = CARPACK.cars > 0;
    }
    if (typeof performance !== 'undefined') CARPACK.ms = Math.round(performance.now() - t0);
    return CARPACK.cars;
}
