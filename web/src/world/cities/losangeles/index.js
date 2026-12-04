// The world's own pieces of this city (round 21; docs/ADDING-A-CITY.md): the builders of its landmark
// hooks (data/cities/losangeles.js `landmarks`: each names one of these), and anything else only this city has.
// A builder is  name(ctx)  with ctx = { G, x, z, y, yaw, def } (G: world/lots.js's own primitives: box, plain,
// cyl, gable, tree, prop, ground, sign, mark ...; x, z, y: the hook's place in the game; def: the hook).
export default {
    landmarks: {},
};
