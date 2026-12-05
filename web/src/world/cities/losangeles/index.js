// The world's own pieces of Los Angeles (round 21; docs/ADDING-A-CITY.md): the builders of its landmark
// hooks (data/cities/losangeles.js `landmarks`: each names one of these), and what else only this city has.
// A builder is  name(ctx)  with ctx = { G, x, z, y, yaw, def } (G: world/lots.js's own primitives).
import { LANDMARKS } from './landmarks.js';
import { dress } from './look.js';
import { buildAirport } from '../airport/build.js';
import { beach } from './beach.js';
import './people.js';      // (the street people's mix, clothes and lines, the radio hosts' lines: only when Los Angeles is played)

export default {
    landmarks: {
        ...LANDMARKS,
        airport: buildAirport,      // (round 23: the airport, world/cities/airport/)
        // (round 23) the beach, its boardwalk and Starlight Pier on the game's own coast (./beach.js)
        beach,
        // (the city-wide dressing, billboards, murals and hill scrub, is laid once, with the first landmark; if it fails the
        // city is only plainer)
        hollywoodSign(ctx) {
            LANDMARKS.hollywoodSign(ctx);
            try { ctx.G.C.laLook = dress(ctx.G); } catch (e) { console.warn(`Los Angeles street dressing: ${e && e.message}`); }
        },
    },
};
