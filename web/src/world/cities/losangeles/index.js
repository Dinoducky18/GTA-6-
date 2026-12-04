// The world's own pieces of Los Angeles (round 21; docs/ADDING-A-CITY.md): the builders of its landmark
// hooks (data/cities/losangeles.js `landmarks`: each names one of these), and what else only this city has.
// A builder is  name(ctx)  with ctx = { G, x, z, y, yaw, def } (G: world/lots.js's own primitives).
import { LANDMARKS } from './landmarks.js';

export default {
    landmarks: LANDMARKS,
};
