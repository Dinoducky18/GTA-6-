// Las Vegas (round 21): what the city runs by itself once the game stands (browser only: three.js). The game calls
// install(game) through the cities' runtime registry (world/cities/runtime.js; game/cities.js installCities):
// the landmark meshes and their moving parts, the casino games, the desert, the city's street people.
import { CITY } from '../../../core/city.js';
import { GROUND_COLORS, KIND_GROUND } from '../../terrain.js';
import { SITES } from './kit.js';
import { VegasScene } from './scene.js';
import { Casino } from './casino.js';
import { installPeople } from './people.js';
import { FremontScene } from './fremont_rt.js';

const HERE = CITY === 'lasvegas';
// ---- the desert's ground: where the game's rules lay grass, lawn or forest floor, this city has sand, gravel
// and dry scrub (the parks and the golf course stay green: they are watered). Only when this city is played.
if (HERE) {
    Object.assign(GROUND_COLORS, { grass: [196, 174, 132], lawn: [190, 170, 134], forest: [200, 176, 132], dirt: [176, 150, 112], pasture: [196, 176, 130], hay: [200, 180, 132], plough: [184, 158, 118], wheat: [204, 182, 136], corn: [192, 172, 128], soy: [196, 176, 132], park: [118, 150, 84] });
    Object.assign(KIND_GROUND, { villas: [192, 170, 130], civic: [186, 168, 128], farm: [200, 176, 132], forest: [198, 174, 130], woods: [198, 174, 130], ridge: [196, 172, 128], suburb: [190, 170, 132], airfield: [200, 178, 134], marina: [190, 170, 130], airport: [186, 170, 134], port: [168, 160, 142], industry: [160, 144, 116], foundry: [160, 144, 116] });
}

export default {
    // Returns the piece the game updates each frame.
    install(game) {
        if (!HERE) return null;
        const scene = new VegasScene(game);
        const casino = game.casino = new Casino(game, [...SITES.values()]);
        try { installPeople(game); } catch (e) { console.warn('Las Vegas people:', e && e.message); }
        // (round 23) Fremont Street's canopy, zip line and crowd (./fremont_rt.js)
        let fremont = null;
        try { const fs = SITES.get('lv_fremont'); if (fs && fs.layout) fremont = new FremontScene(game, fs); } catch (e) { console.warn('Fremont Street:', e && e.message); }
        game.lasvegas = { scene, casino, sites: SITES, fremont };
        return { perfName: 'lasvegas', modal: true, update(dt) { scene.update(dt); casino.update(dt); if (fremont) fremont.update(dt, game.world.sky ? game.world.sky.night : 0); } };
    },
};
