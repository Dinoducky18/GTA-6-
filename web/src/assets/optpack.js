// Round 31 (sbs-r31-optimize): the Optimization pack at start-up. Its files for the city being played are read once,
// before the land is built, into world/optdata.js OPT (the far skyline, the baked building light); the world takes them
// from there when it needs them and checks they match the map it built. No pack: nothing read, nothing changed.
import { hasPack, packFile } from './packs.js';
import { OPT } from '../world/optdata.js';
import { CITY } from '../core/city.js';

export async function optStart() {
    if (!hasPack('opt')) return false;
    try {
        const [sky, bake] = await Promise.all([packFile('opt', `sky/${CITY}.bin`), packFile('opt', `bake/${CITY}.bin`)]);
        OPT.sky = sky || null; OPT.bake = bake || null;
    } catch (e) { console.warn('optimization pack: not read', e); OPT.sky = OPT.bake = null; }
    return !!(OPT.sky || OPT.bake);
}
