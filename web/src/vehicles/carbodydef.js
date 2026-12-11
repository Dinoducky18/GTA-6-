// Round 27: body definitions. A car listed here gets a body of its own instead of one grown
// from the shared template (carshape.js): its side silhouette, its plan, how its section
// changes along the car, and the lines drawn into its surface, all in metres measured off
// the real car's published dimensions and its design. The lamps, grilles and fittings still
// come from its design sheet (cardesign.js); the cuts into doors, bonnet, boot and glass,
// the crash cage and the soft body work on it as on any other car.
//
//   top     the upper line in side view, nose (x = 0) to tail: [x, height, corner radius, tag]. Tags name the
//           points the rest of the generator needs: 'nose' (leading edge of the bonnet), 'cowl' (foot of the
//           windscreen), 'roof0' (top of the windscreen), 'roof1' (end of the roof), 'deck' (foot of the rear
//           window), 'tail' (trailing edge of the boot or hatch). The first point is the bumper's tip, the last
//           the tail's.
//   bot     the underside in side view (optional): chin, sill, the tail's lower edge
//   plan    the half width of the body at its widest point of each section, along the car: [x, half width]
//   belt    the window line (foot of the side glass): [x, height]
//   waist   the height of the widest point of the section (where the side is fullest): [x, height]
//   edge    the height of the edge where the side turns into the bonnet or the boot: [x, height]
//   sec     the section's shape along the car: [x, { tumble, shoulder, lowIn, upIn, crown, crownB, topP }]
//   lines   creases in the side: ridge, groove, or step (the skin below stands out), carshape.js bodyDress
//   tops    raised areas on bonnet or boot: power domes, ridges
//   o       anything else of the generator's options for this car (flare, bowF, cornerR...)
//
// Shapes are this game's own, grown by code; no 3D model or drawing of anyone's is used.

const deg = (r) => r * 180 / Math.PI;

export const BODY = {
    // Chevrolet Camaro SS (2019), 4.784 x 1.897 x 1.348, wheelbase 2.811. Long flat bonnet that runs
    // straight into an upright blunt nose; a chopped glasshouse sitting far back on a very high waist that
    // rises to the tail; tight fast windscreen and a short deck with a ducktail; wide shoulders and strong
    // tumblehome; a crease along the front wing from the lamp; the rear haunch, a step that rises from the
    // door over the rear wheel to the tail lamps; sculpted lower doors; SS bonnet dome.
    muscle: {
        top: [[0, 0.5, 0], [0.025, 0.66, 0.04], [0.075, 0.8, 0.04, 'nose'], [0.45, 0.855, 0.35], [1.1, 0.925, 0.5], [1.84, 0.985, 0.07, 'cowl'],
            [2.62, 1.348, 0.3, 'roof0'], [3.24, 1.318, 0.4, 'roof1'], [3.98, 1.035, 0.09, 'deck'], [4.6, 1.03, 0.1], [4.715, 1.052, 0.01, 'tail'], [4.755, 0.88, 0.05], [4.784, 0.6, 0]],
        bot: [[0, 0.5, 0], [0.035, 0.3, 0.04], [0.11, 0.17, 0.04], [0.6, 0.18, 0.12], [4.25, 0.18, 0.12], [4.66, 0.28, 0.05], [4.75, 0.42, 0.04], [4.784, 0.6, 0]],
        plan: [[0, 0.66], [0.07, 0.8], [0.22, 0.875], [0.55, 0.918], [0.93, 0.93], [1.5, 0.924], [2.25, 0.912], [2.95, 0.925], [3.74, 0.946], [4.25, 0.93], [4.6, 0.885], [4.784, 0.76]],
        belt: [[1.8, 0.99], [2.3, 1.0], [3.0, 1.045], [3.7, 1.085]],
        waist: [[0.08, 0.62], [0.9, 0.7], [2.2, 0.67], [3.0, 0.72], [3.75, 0.8], [4.65, 0.76]],
        edge: [[0.08, 0.79], [0.9, 0.87], [1.8, 0.972], [3.98, 1.02], [4.7, 1.015]],
        sec: [[0, { tumble: 36, shoulder: 0.05, lowIn: 0.03, upIn: 0.02, crown: 0.03, topP: 2.6 }], [0.5, { lowIn: 0.05, upIn: 0.065 }], [1.9, { shoulder: 0.05 }], [2.7, { tumble: 40, shoulder: 0.1 }], [3.6, { upIn: 0.08, tumble: 44, shoulder: 0.15 }]],
        lines: [
            { y: [[0.22, 0.79], [1.0, 0.815], [1.9, 0.8], [2.3, 0.78]], d: 0.009, w: 0.028 },                         // the front wing's crease from the lamp
            { y: [[2.15, 0.7], [2.9, 0.775], [3.6, 0.845], [4.55, 0.86]], d: 0.024, w: 0.03, kind: 'step', below: 0.22 },  // the rear haunch
            { y: [[1.25, 0.43], [2.4, 0.4], [3.15, 0.46]], d: 0.014, w: 0.06, kind: 'groove' },                         // the lower door sculpting
        ],
        tops: [{ x: [0.25, 1.75], c: 0, w: 0.26, e: 0.14, d: 0.018, fade: 0.3 }],
        o: { bumperK: 6, lip: false, flare: 0.01, haunch: 0, bowF: 0.05, cornerR: 0.13, bowR: 0.05, cornerRT: 0.12 },
    },
    // Ford Mustang GT (2018, S550), 4.784 x 1.916 x 1.381, wheelbase 2.72. The shark nose: the top of the grille is its
    // foremost point and the face leans back from it; long bonnet with a raised centre between two vents; the
    // fastback, one long fall from the top of the screen to a short ducktail deck; a shoulder line from the lamp
    // over the front wheel; the rear haunch rising over the rear wheel; a lower crease rising from behind the
    // front wheel towards the rear; three upright tail bars a side in a concave black panel.
    mustang: {
        top: [[0, 0.71, 0], [0.035, 0.775, 0.03], [0.09, 0.8, 0.04, 'nose'], [0.6, 0.86, 0.4], [1.2, 0.93, 0.5], [1.86, 1.0, 0.07, 'cowl'],
            [2.63, 1.381, 0.32, 'roof0'], [2.95, 1.362, 0.5, 'roof1'], [4.24, 1.035, 0.14, 'deck'], [4.6, 1.035, 0.08], [4.735, 1.05, 0.01, 'tail'], [4.765, 0.88, 0.05], [4.784, 0.62, 0]],
        bot: [[0, 0.71, 0], [0.09, 0.45, 0.05], [0.19, 0.18, 0.05], [0.6, 0.18, 0.12], [4.25, 0.18, 0.12], [4.66, 0.3, 0.05], [4.75, 0.45, 0.04], [4.784, 0.62, 0]],
        plan: [[0, 0.62], [0.07, 0.79], [0.22, 0.87], [0.55, 0.918], [0.89, 0.932], [1.6, 0.926], [2.3, 0.916], [3.0, 0.94], [3.61, 0.957], [4.2, 0.94], [4.58, 0.89], [4.784, 0.75]],
        belt: [[1.84, 1.0], [2.5, 1.01], [3.3, 1.05], [3.9, 1.075]],
        waist: [[0.08, 0.6], [0.89, 0.72], [2.2, 0.7], [3.0, 0.75], [3.62, 0.82], [4.65, 0.78]],
        edge: [[0.08, 0.79], [0.9, 0.86], [1.84, 0.988], [4.24, 1.022], [4.73, 1.035]],
        sec: [[0, { tumble: 32, shoulder: 0.05, lowIn: 0.025, upIn: 0.02, crown: 0.03, topP: 2.5 }], [0.5, { lowIn: 0.045, upIn: 0.06 }], [1.9, { shoulder: 0.05 }], [2.8, { tumble: 36, shoulder: 0.09 }], [3.7, { tumble: 40, shoulder: 0.13, upIn: 0.075 }]],
        lines: [
            { y: [[0.2, 0.79], [1.0, 0.83], [1.8, 0.85], [2.4, 0.83]], d: 0.008, w: 0.026 },                              // the shoulder line from the lamp
            { y: [[2.3, 0.74], [3.0, 0.795], [3.6, 0.855], [4.6, 0.87]], d: 0.022, w: 0.03, kind: 'step', below: 0.24 },     // the rear haunch
            { y: [[1.3, 0.48], [2.4, 0.54], [3.25, 0.62]], d: 0.011, w: 0.032 },                                          // the lower crease rising to the rear
        ],
        tops: [{ x: [0.25, 1.75], c: 0, w: 0.2, e: 0.12, d: 0.02, fade: 0.3 }],
        o: { bumperK: 6, lip: false, flare: 0.01, haunch: 0, bowF: 0.06, cornerR: 0.15, bowR: 0.05, cornerRT: 0.12, cPillar: 0.55 },
    },
    // Dodge Challenger R/T (2019), 5.02 x 1.92 x 1.46, wheelbase 2.95. Long, straight and slab-sided: an upright face,
    // a long flat bonnet with a raised centre and scoop, an upright screen and a long flat roof, a long flat deck
    // that ends square; one crisp straight crease along the whole side at the top of the wheels, kicking up over
    // the rear one; the lower doors scooped in; almost no taper in plan, tight corners.
    challenger: {
        top: [[0, 0.56, 0], [0.012, 0.78, 0.02], [0.035, 0.9, 0.03, 'nose'], [0.7, 0.955, 0.5], [1.4, 1.0, 0.5], [2.05, 1.06, 0.06, 'cowl'],
            [2.78, 1.46, 0.22, 'roof0'], [3.45, 1.425, 0.28, 'roof1'], [4.34, 1.085, 0.07, 'deck'], [4.97, 1.06, 0.015, 'tail'], [5.0, 0.86, 0.03], [5.02, 0.58, 0]],
        bot: [[0, 0.56, 0], [0.03, 0.34, 0.03], [0.08, 0.18, 0.04], [0.6, 0.18, 0.12], [4.5, 0.18, 0.12], [4.9, 0.28, 0.04], [4.99, 0.4, 0.03], [5.02, 0.58, 0]],
        plan: [[0, 0.83], [0.05, 0.9], [0.25, 0.94], [0.92, 0.955], [2.0, 0.952], [2.9, 0.952], [3.87, 0.96], [4.6, 0.952], [4.9, 0.93], [5.02, 0.86]],
        belt: [[2.03, 1.06], [3.0, 1.065], [3.6, 1.075], [4.0, 1.085]],
        waist: [[0.05, 0.8], [0.92, 0.85], [3.2, 0.86], [3.87, 0.9], [4.95, 0.88]],
        edge: [[0.04, 0.89], [1.0, 0.935], [2.03, 1.045], [4.34, 1.07], [4.97, 1.05]],
        sec: [[0, { tumble: 24, shoulder: 0.05, lowIn: 0.03, upIn: 0.03, crown: 0.025, crownB: 0.03, topP: 3 }], [2.8, { shoulder: 0.07 }], [4.0, { shoulder: 0.08 }]],
        lines: [
            { y: [[0.1, 0.855], [1.5, 0.86], [3.2, 0.865], [3.75, 0.905], [4.95, 0.905]], d: 0.012, w: 0.022 },           // the full-length crease, kicking up at the rear
            { y: [[1.45, 0.47], [2.4, 0.5], [3.35, 0.58]], d: 0.018, w: 0.08, kind: 'groove' },                          // the scooped lower doors
        ],
        tops: [{ x: [0.3, 1.9], c: 0, w: 0.3, e: 0.06, d: 0.022, fade: 0.25 }],
        o: { bumperK: 6, flare: 0.006, haunch: 0, bowF: 0.03, cornerR: 0.09, bowR: 0.025, cornerRT: 0.08, crease: true, cPillar: 0.62 },
    },
    // Dodge Charger R/T (2019), 5.1 x 1.905 x 1.48, wheelbase 3.05. A long four-door with a coupe-like roof: the roof
    // falls in a long arc to a short high deck; a low wide nose; high shoulders; the doors' famous scallops, two
    // concave sweeps cut in the lower doors rising to the rear; a hip over the rear wheel.
    charger: {
        top: [[0, 0.6, 0], [0.03, 0.74, 0.03], [0.08, 0.83, 0.04, 'nose'], [0.7, 0.9, 0.5], [1.25, 0.96, 0.5], [1.86, 1.02, 0.07, 'cowl'],
            [2.6, 1.48, 0.3, 'roof0'], [3.42, 1.44, 0.55, 'roof1'], [4.48, 1.07, 0.1, 'deck'], [5.04, 1.06, 0.02, 'tail'], [5.075, 0.88, 0.04], [5.1, 0.6, 0]],
        bot: [[0, 0.6, 0], [0.05, 0.36, 0.04], [0.13, 0.18, 0.04], [0.6, 0.18, 0.12], [4.6, 0.18, 0.12], [4.98, 0.3, 0.04], [5.07, 0.44, 0.03], [5.1, 0.6, 0]],
        plan: [[0, 0.7], [0.07, 0.83], [0.25, 0.9], [0.95, 0.935], [1.8, 0.93], [2.6, 0.925], [3.4, 0.935], [4.0, 0.952], [4.7, 0.93], [5.1, 0.8]],
        belt: [[1.84, 1.02], [2.6, 1.03], [3.6, 1.065], [4.1, 1.075]],
        waist: [[0.07, 0.66], [0.95, 0.76], [2.6, 0.74], [4.0, 0.84], [5.0, 0.8]],
        edge: [[0.07, 0.82], [1.0, 0.9], [1.84, 1.005], [4.48, 1.055], [5.04, 1.045]],
        sec: [[0, { tumble: 26, shoulder: 0.05, lowIn: 0.04, upIn: 0.05, crown: 0.03 }], [2.6, { tumble: 30, shoulder: 0.07 }], [4.0, { tumble: 34, shoulder: 0.1 }]],
        lines: [
            { y: [[1.35, 0.48], [1.9, 0.53], [2.45, 0.6]], d: 0.022, w: 0.07, kind: 'groove' },                          // the front door's scallop
            { y: [[2.55, 0.5], [3.1, 0.56], [3.65, 0.64]], d: 0.022, w: 0.07, kind: 'groove' },                          // the rear door's scallop
            { y: [[2.6, 0.78], [3.4, 0.81], [4.0, 0.86], [4.95, 0.86]], d: 0.016, w: 0.03, kind: 'step', below: 0.2 },      // the hip over the rear wheel
        ],
        tops: [{ x: [0.3, 1.7], c: 0, w: 0.28, e: 0.1, d: 0.016, fade: 0.25 }],
        o: { bumperK: 6, flare: 0.008, haunch: 0, bowF: 0.05, cornerR: 0.13, cPillar: 0.6 },
    },
    // Chevrolet Corvette Stingray (2020, C8), 4.63 x 1.934 x 1.234, wheelbase 2.722. Mid-engined: a low pointed nose
    // with a short steep front lid, the cab pushed far forward, a very fast screen, a short roof, then the long glass
    // engine cover falling gently to a high square tail; the huge intake scooped into the side ahead of the rear
    // wheel, the wing tops standing above the bonnet, sharp creases everywhere.
    corvette: {
        pointed: true,
        top: [[0, 0.38, 0], [0.06, 0.5, 0.05], [0.3, 0.64, 0.06, 'nose'], [0.85, 0.75, 0.4], [1.45, 0.86, 0.06, 'cowl'],
            [2.3, 1.234, 0.3, 'roof0'], [2.78, 1.205, 0.35, 'roof1'], [3.6, 1.06, 0.4], [4.05, 1.005, 0.1, 'deck'], [4.585, 1.0, 0.01, 'tail'], [4.61, 0.82, 0.03], [4.63, 0.55, 0]],
        bot: [[0, 0.38, 0], [0.05, 0.24, 0.03], [0.15, 0.13, 0.04], [0.6, 0.155, 0.12], [4.2, 0.155, 0.12], [4.5, 0.26, 0.04], [4.6, 0.4, 0.03], [4.63, 0.55, 0]],
        plan: [[0, 0.5], [0.1, 0.72], [0.4, 0.86], [1.1, 0.935], [1.8, 0.92], [2.6, 0.9], [3.3, 0.95], [3.82, 0.967], [4.4, 0.94], [4.63, 0.84]],
        belt: [[1.45, 0.87], [2.2, 0.9], [2.9, 0.96]],
        waist: [[0.1, 0.42], [1.1, 0.58], [2.5, 0.55], [3.8, 0.68], [4.6, 0.7]],
        edge: [[0.2, 0.58], [1.1, 0.78], [1.45, 0.85], [4.05, 0.99], [4.58, 0.985]],
        sec: [[0, { tumble: 34, shoulder: 0.08, lowIn: 0.05, upIn: 0.06, crown: 0.025 }], [2.3, { shoulder: 0.1 }], [3.3, { shoulder: 0.2, tumble: 40 }]],
        lines: [
            { y: [[0.4, 0.66], [1.1, 0.78], [1.7, 0.8], [2.3, 0.76]], d: 0.012, w: 0.025 },                              // the crease along the top of the front wing
            { y: [[2.2, 0.7], [3.0, 0.78], [3.8, 0.84], [4.55, 0.84]], d: 0.02, w: 0.025, kind: 'step', below: 0.18 },     // over the rear wheel
            { y: [[1.2, 0.36], [2.2, 0.34], [3.0, 0.4]], d: 0.012, w: 0.05, kind: 'groove' },                            // the sill
        ],
        tops: [{ x: [0.35, 1.35], c: 0.42, w: 0.12, e: 0.08, d: 0.02, fade: 0.2 }],
        pockets: [{ x0: 2.72, x1: 3.3, y0: 0.42, y1: 0.8, lean: -0.22, d: 0.07, e: 0.05, dark: true }],      // the big intake ahead of the rear wheel
        o: { cabEnd: 2.98, sideIntake: false, bumperK: 6, flare: 0.01, haunch: 0, fenderPeak: 0, bowF: 0.1, cornerR: 0.22, cPillar: 0.35 },
    },

    policecharger: 'charger',
    // Ford Police Interceptor (2013, the Taurus-based saloon), 5.15 x 1.94 x 1.545, wheelbase 2.868. Tall and heavy: a
    // very high waist with small windows, a tall blunt face, a thick C-pillar onto a high short boot, a straight
    // shoulder line and a bulge over each wheel.
    police: {
        top: [[0, 0.6, 0], [0.025, 0.82, 0.03], [0.07, 0.94, 0.04, 'nose'], [0.8, 1.0, 0.5], [1.94, 1.08, 0.07, 'cowl'],
            [2.7, 1.545, 0.3, 'roof0'], [3.5, 1.515, 0.4, 'roof1'], [4.4, 1.135, 0.1, 'deck'], [5.08, 1.12, 0.02, 'tail'], [5.12, 0.94, 0.04], [5.15, 0.62, 0]],
        bot: [[0, 0.6, 0], [0.05, 0.36, 0.04], [0.13, 0.18, 0.04], [0.6, 0.18, 0.12], [4.7, 0.18, 0.12], [5.05, 0.3, 0.04], [5.12, 0.44, 0.03], [5.15, 0.62, 0]],
        plan: [[0, 0.78], [0.06, 0.88], [0.3, 0.935], [1.0, 0.965], [2.4, 0.96], [3.87, 0.968], [4.7, 0.95], [5.0, 0.91], [5.15, 0.84]],
        belt: [[1.92, 1.08], [2.8, 1.1], [3.8, 1.13], [4.2, 1.14]],
        waist: [[0.06, 0.78], [1.0, 0.84], [3.0, 0.84], [3.87, 0.88], [5.1, 0.86]],
        edge: [[0.06, 0.93], [1.0, 0.99], [1.92, 1.065], [4.4, 1.12], [5.08, 1.105]],
        sec: [[0, { tumble: 24, shoulder: 0.06, lowIn: 0.04, upIn: 0.04, crown: 0.03 }], [3.0, { shoulder: 0.08 }]],
        lines: [
            { y: [[0.15, 0.93], [1.5, 0.97], [3.5, 1.0], [5.0, 1.02]], d: 0.007, w: 0.022 },                             // the shoulder line
            { y: [[1.4, 0.5], [3.0, 0.52], [3.6, 0.55]], d: 0.009, w: 0.04 },                                            // the lower door crease
        ],
        tops: [{ x: [0.25, 1.8], c: 0, w: 0.3, e: 0.12, d: 0.012, fade: 0.3 }],
        o: { bumperK: 6, flare: 0.012, haunch: 0, bowF: 0.06, cornerR: 0.16, cPillar: 0.5 },
    },
    // Honda Civic (2022), 4.674 x 1.802 x 1.415, wheelbase 2.735. Calm and low: a long low bonnet with a flat
    // nose, the screen pushed back, a long roof that runs in a fastback-like fall to a short deck, a waist that is
    // dead level, flat sides with one straight crisp shoulder line from the lamp to the tail lamp.
    civic: {
        top: [[0, 0.56, 0], [0.04, 0.7, 0.04], [0.11, 0.745, 0.04, 'nose'], [0.9, 0.82, 0.5], [1.74, 0.955, 0.07, 'cowl'],
            [2.52, 1.415, 0.32, 'roof0'], [3.15, 1.39, 0.5, 'roof1'], [4.2, 1.03, 0.12, 'deck'], [4.62, 1.035, 0.02, 'tail'], [4.65, 0.88, 0.04], [4.674, 0.6, 0]],
        bot: [[0, 0.56, 0], [0.06, 0.34, 0.04], [0.14, 0.17, 0.04], [0.6, 0.18, 0.12], [4.3, 0.18, 0.12], [4.6, 0.3, 0.04], [4.66, 0.44, 0.03], [4.674, 0.6, 0]],
        plan: [[0, 0.68], [0.08, 0.81], [0.3, 0.87], [0.92, 0.895], [2.3, 0.892], [3.65, 0.9], [4.3, 0.885], [4.674, 0.78]],
        belt: [[1.72, 0.965], [2.7, 0.975], [3.6, 0.99], [4.0, 1.0]],
        waist: [[0.08, 0.66], [0.92, 0.76], [3.65, 0.79], [4.6, 0.78]],
        edge: [[0.1, 0.74], [0.92, 0.82], [1.72, 0.945], [4.2, 1.015], [4.62, 1.02]],
        sec: [[0, { tumble: 26, shoulder: 0.05, lowIn: 0.035, upIn: 0.035, crown: 0.03 }], [3.2, { shoulder: 0.07 }]],
        lines: [
            { y: [[0.2, 0.83], [1.5, 0.86], [3.0, 0.87], [4.55, 0.88]], d: 0.009, w: 0.02 },                             // the straight shoulder line
            { y: [[1.35, 0.42], [2.6, 0.43], [3.35, 0.45]], d: 0.007, w: 0.03, kind: 'groove' },
        ],
        o: { bumperK: 6, flare: 0.008, haunch: 0, bowF: 0.06, cornerR: 0.16, cPillar: 0.55 },
    },
    // Toyota Corolla (2020 saloon), 4.63 x 1.78 x 1.435, wheelbase 2.7. Sporty and pointed: a low nose that
    // wedges forward, a waist rising towards the tail, a shoulder crease climbing from the lamp to the tail
    // lamp and a lower crease climbing from behind the front wheel to the rear bumper.
    corolla: {
        top: [[0, 0.5, 0], [0.05, 0.68, 0.05], [0.13, 0.76, 0.05, 'nose'], [0.9, 0.85, 0.5], [1.7, 0.98, 0.07, 'cowl'],
            [2.45, 1.435, 0.3, 'roof0'], [3.15, 1.41, 0.45, 'roof1'], [4.12, 1.045, 0.1, 'deck'], [4.58, 1.055, 0.02, 'tail'], [4.61, 0.88, 0.04], [4.63, 0.6, 0]],
        bot: [[0, 0.5, 0], [0.06, 0.3, 0.04], [0.15, 0.17, 0.04], [0.6, 0.18, 0.12], [4.25, 0.18, 0.12], [4.56, 0.3, 0.04], [4.62, 0.44, 0.03], [4.63, 0.6, 0]],
        plan: [[0, 0.6], [0.1, 0.78], [0.3, 0.855], [0.94, 0.885], [2.2, 0.88], [3.64, 0.89], [4.3, 0.875], [4.63, 0.76]],
        belt: [[1.68, 0.985], [2.6, 1.005], [3.5, 1.04], [3.9, 1.05]],
        waist: [[0.1, 0.6], [0.94, 0.72], [2.5, 0.73], [3.64, 0.79], [4.58, 0.8]],
        edge: [[0.12, 0.75], [0.94, 0.84], [1.68, 0.97], [4.12, 1.03], [4.58, 1.04]],
        sec: [[0, { tumble: 26, shoulder: 0.05, lowIn: 0.04, upIn: 0.05, crown: 0.03 }], [3.2, { shoulder: 0.08 }]],
        lines: [
            { y: [[0.25, 0.79], [1.5, 0.84], [3.0, 0.89], [4.5, 0.93]], d: 0.009, w: 0.022 },                            // the climbing shoulder crease
            { y: [[1.3, 0.42], [2.5, 0.46], [3.4, 0.53]], d: 0.011, w: 0.032 },                                          // the lower crease
        ],
        o: { bumperK: 6, flare: 0.01, haunch: 0, bowF: 0.08, cornerR: 0.18, cPillar: 0.5 },
    },
    // Toyota Camry (2018), 4.885 x 1.84 x 1.445, wheelbase 2.825. Low and sculpted: the screen pushed back, the roof
    // sweeping down to a short deck; a shoulder line from the lamp rising to the tail lamp, a strong lower line
    // sweeping up from the front wheel into the rear bumper, a hip over the rear wheel.
    saloon: {
        top: [[0, 0.48, 0], [0.05, 0.68, 0.05], [0.13, 0.77, 0.05, 'nose'], [0.9, 0.86, 0.5], [1.74, 0.99, 0.07, 'cowl'],
            [2.56, 1.445, 0.32, 'roof0'], [3.22, 1.42, 0.5, 'roof1'], [4.3, 1.04, 0.12, 'deck'], [4.83, 1.05, 0.02, 'tail'], [4.86, 0.88, 0.04], [4.885, 0.6, 0]],
        bot: [[0, 0.48, 0], [0.06, 0.28, 0.04], [0.16, 0.17, 0.04], [0.6, 0.18, 0.12], [4.45, 0.18, 0.12], [4.8, 0.3, 0.04], [4.87, 0.44, 0.03], [4.885, 0.6, 0]],
        plan: [[0, 0.62], [0.1, 0.8], [0.32, 0.885], [0.98, 0.915], [2.3, 0.91], [3.8, 0.92], [4.5, 0.9], [4.885, 0.78]],
        belt: [[1.72, 0.995], [2.7, 1.01], [3.6, 1.04], [4.05, 1.05]],
        waist: [[0.1, 0.6], [0.98, 0.72], [2.6, 0.72], [3.8, 0.8], [4.8, 0.8]],
        edge: [[0.12, 0.76], [0.98, 0.85], [1.72, 0.98], [4.3, 1.025], [4.83, 1.035]],
        sec: [[0, { tumble: 27, shoulder: 0.05, lowIn: 0.04, upIn: 0.05, crown: 0.03 }], [3.3, { shoulder: 0.08 }]],
        lines: [
            { y: [[0.25, 0.8], [1.6, 0.85], [3.2, 0.88], [4.75, 0.91]], d: 0.008, w: 0.022 },
            { y: [[1.35, 0.4], [2.6, 0.45], [3.5, 0.56], [4.2, 0.62]], d: 0.014, w: 0.035, kind: 'step', below: 0.16 },
            { y: [[3.2, 0.78], [3.8, 0.82], [4.7, 0.83]], d: 0.01, w: 0.04, kind: 'step', below: 0.2 },
        ],
        o: { bumperK: 6, flare: 0.01, haunch: 0, bowF: 0.08, cornerR: 0.18, cPillar: 0.5 },
    },
    taxi: 'saloon',
    // Honda Accord (2023), 4.97 x 1.86 x 1.45, wheelbase 2.83. Long, low and plain: a long bonnet, a fastback-like
    // roof with a very long rear window, a short deck; one long straight shoulder line, very little else.
    accord: {
        top: [[0, 0.56, 0], [0.04, 0.72, 0.04], [0.1, 0.78, 0.04, 'nose'], [0.95, 0.86, 0.5], [1.8, 0.98, 0.07, 'cowl'],
            [2.62, 1.45, 0.32, 'roof0'], [3.18, 1.43, 0.55, 'roof1'], [4.45, 1.05, 0.12, 'deck'], [4.92, 1.06, 0.02, 'tail'], [4.95, 0.88, 0.04], [4.97, 0.6, 0]],
        bot: [[0, 0.56, 0], [0.06, 0.34, 0.04], [0.15, 0.17, 0.04], [0.6, 0.18, 0.12], [4.55, 0.18, 0.12], [4.88, 0.3, 0.04], [4.95, 0.44, 0.03], [4.97, 0.6, 0]],
        plan: [[0, 0.7], [0.08, 0.83], [0.3, 0.895], [0.97, 0.925], [2.4, 0.922], [3.8, 0.93], [4.55, 0.915], [4.97, 0.8]],
        belt: [[1.78, 0.985], [2.8, 0.995], [3.7, 1.02], [4.15, 1.03]],
        waist: [[0.08, 0.66], [0.97, 0.76], [3.8, 0.79], [4.9, 0.79]],
        edge: [[0.1, 0.77], [0.97, 0.85], [1.78, 0.97], [4.45, 1.035], [4.92, 1.045]],
        sec: [[0, { tumble: 26, shoulder: 0.05, lowIn: 0.035, upIn: 0.04, crown: 0.03 }], [3.3, { shoulder: 0.07 }]],
        lines: [{ y: [[0.2, 0.84], [1.8, 0.87], [3.6, 0.88], [4.85, 0.89]], d: 0.008, w: 0.02 }],
        o: { bumperK: 6, flare: 0.008, haunch: 0, bowF: 0.06, cornerR: 0.15, cPillar: 0.55 },
    },
    // Ford Explorer (2020), 5.05 x 2.004 x 1.775, wheelbase 3.025. A long upright SUV: a tall square nose, a long
    // bonnet, a raked screen, a long flat roof, the hatch leaning forward; a shoulder line along the doors kicking
    // up at the rear quarter, a broad lower sill.
    explorer: {
        top: [[0, 0.64, 0], [0.025, 0.95, 0.03], [0.07, 1.04, 0.04, 'nose'], [0.9, 1.08, 0.5], [1.62, 1.12, 0.06, 'cowl'],
            [2.46, 1.775, 0.25, 'roof0'], [4.6, 1.745, 0.2, 'roof1'], [4.97, 1.2, 0.06, 'deck'], [5.0, 1.0, 0.06, 'tail'], [5.03, 0.85, 0.04], [5.05, 0.66, 0]],
        bot: [[0, 0.64, 0], [0.06, 0.42, 0.04], [0.16, 0.26, 0.04], [0.6, 0.26, 0.12], [4.6, 0.26, 0.12], [4.97, 0.36, 0.04], [5.03, 0.5, 0.03], [5.05, 0.66, 0]],
        plan: [[0, 0.85], [0.06, 0.93], [0.3, 0.975], [0.93, 1.0], [2.4, 0.99], [3.95, 1.0], [4.7, 0.99], [5.05, 0.93]],
        belt: [[1.6, 1.13], [2.8, 1.14], [3.9, 1.17], [4.5, 1.22]],
        waist: [[0.06, 0.86], [0.93, 0.92], [3.95, 0.95], [5.0, 0.96]],
        edge: [[0.07, 1.03], [0.93, 1.07], [1.6, 1.105], [4.97, 1.19]],
        sec: [[0, { tumble: 16, shoulder: 0.045, lowIn: 0.035, upIn: 0.04, crown: 0.03 }]],
        lines: [
            { y: [[0.2, 1.0], [2.0, 1.03], [3.6, 1.05], [4.3, 1.1], [4.95, 1.12]], d: 0.009, w: 0.022 },
            { y: [[1.4, 0.56], [3.4, 0.58]], d: 0.01, w: 0.035, kind: 'step', below: 0.15 },
        ],
        o: { bumperK: 6, flare: 0.015, haunch: 0, bowF: 0.04, cornerR: 0.13, cPillar: 0.16 },
    },
    policesuv: 'explorer',
    // Chevrolet Tahoe (2021), 5.352 x 2.058 x 1.927, wheelbase 3.071. A tall square box: a tall flat bonnet, a near
    // upright face, a steep screen, a dead flat roof and an upright tailgate; slab sides with a crisp shoulder line,
    // square arches with flat flares.
    tahoe: {
        top: [[0, 0.72, 0], [0.02, 1.08, 0.02], [0.055, 1.21, 0.03, 'nose'], [0.9, 1.26, 0.6], [1.72, 1.31, 0.05, 'cowl'],
            [2.4, 1.927, 0.16, 'roof0'], [5.0, 1.905, 0.1, 'roof1'], [5.3, 1.4, 0.04, 'deck'], [5.315, 1.2, 0.04, 'tail'], [5.34, 0.95, 0.03], [5.352, 0.74, 0]],
        bot: [[0, 0.72, 0], [0.05, 0.46, 0.03], [0.14, 0.28, 0.04], [0.6, 0.27, 0.12], [4.9, 0.27, 0.12], [5.3, 0.4, 0.03], [5.345, 0.56, 0.02], [5.352, 0.74, 0]],
        plan: [[0, 0.93], [0.05, 0.99], [0.3, 1.015], [0.98, 1.025], [2.5, 1.018], [4.05, 1.028], [5.0, 1.02], [5.352, 0.98]],
        belt: [[1.7, 1.32], [3.0, 1.33], [4.4, 1.35], [5.1, 1.37]],
        waist: [[0.05, 1.0], [0.98, 1.04], [4.05, 1.06], [5.3, 1.06]],
        edge: [[0.05, 1.2], [0.98, 1.25], [1.7, 1.3], [5.3, 1.39]],
        sec: [[0, { tumble: 12, shoulder: 0.04, lowIn: 0.02, upIn: 0.02, crown: 0.025, topP: 3.5 }]],
        lines: [
            { y: [[0.1, 1.13], [2.0, 1.15], [4.0, 1.17], [5.25, 1.19]], d: 0.01, w: 0.02 },
            { y: [[1.45, 0.62], [4.2, 0.63]], d: 0.008, w: 0.03 },
        ],
        o: { bumperK: 6, flare: 0.012, haunch: 0, bowF: 0.025, cornerR: 0.1, cornerRT: 0.08, cPillar: 0.14, hardEdge: true },
    },
    policetahoe: 'tahoe',
    // Ford F-150 (2021 SuperCrew), 5.885 x 2.03 x 1.96, wheelbase 3.69. A towering square nose, a flat bonnet with a
    // raised centre, a steep screen, a short square cab and the bed; slab sides with a crisp line at the top of the
    // doors and bed, a strong step along the lower doors, big square arches.
    pickup: {
        top: [[0, 0.74, 0], [0.02, 1.12, 0.02], [0.05, 1.24, 0.03, 'nose'], [1.0, 1.3, 0.6], [1.78, 1.36, 0.05, 'cowl'],
            [2.46, 1.96, 0.15, 'roof0'], [3.56, 1.94, 0.1, 'roof1'], [3.62, 1.33, 0.03, 'deck'], [5.86, 1.31, 0.02, 'tail'], [5.875, 1.0, 0.02], [5.885, 0.72, 0]],
        bot: [[0, 0.74, 0], [0.05, 0.46, 0.03], [0.14, 0.3, 0.04], [0.6, 0.27, 0.12], [5.4, 0.27, 0.12], [5.85, 0.44, 0.03], [5.885, 0.72, 0]],
        plan: [[0, 0.93], [0.05, 0.98], [0.3, 1.0], [0.95, 1.012], [2.6, 1.005], [4.64, 1.012], [5.6, 1.01], [5.885, 0.99]],
        belt: [[1.76, 1.37], [3.0, 1.38], [3.6, 1.385]],
        waist: [[0.05, 1.0], [0.95, 1.06], [4.64, 1.08], [5.8, 1.08]],
        edge: [[0.05, 1.23], [0.95, 1.29], [1.76, 1.35], [3.62, 1.32], [5.86, 1.3]],
        sec: [[0, { tumble: 12, shoulder: 0.04, lowIn: 0.02, upIn: 0.02, crown: 0.025, topP: 3.5 }]],
        lines: [
            { y: [[0.1, 1.15], [2.0, 1.18], [4.0, 1.2], [5.8, 1.2]], d: 0.01, w: 0.02 },
            { y: [[1.4, 0.7], [3.3, 0.71]], d: 0.016, w: 0.03, kind: 'step', below: 0.2 },
        ],
        tops: [{ x: [0.2, 1.7], c: 0, w: 0.34, e: 0.08, d: 0.025, fade: 0.25 }],
        o: { bumperK: 6, flare: 0.014, haunch: 0, bowF: 0.03, cornerR: 0.1, cPillar: 0.14, hardEdge: true },
    },
    // Ford F-250 Super Duty (2020), 6.75 x 2.03 x 2.03, wheelbase 4.17. As the F-150 but bigger and taller still:
    // the very tall nose and bonnet, a long crew cab, a long bed, deep step along the doors.
    f250: {
        top: [[0, 0.8, 0], [0.02, 1.2, 0.02], [0.05, 1.32, 0.03, 'nose'], [1.0, 1.38, 0.6], [1.82, 1.44, 0.05, 'cowl'],
            [2.5, 2.03, 0.15, 'roof0'], [4.15, 2.01, 0.1, 'roof1'], [4.2, 1.4, 0.03, 'deck'], [6.72, 1.38, 0.02, 'tail'], [6.74, 1.05, 0.02], [6.75, 0.78, 0]],
        bot: [[0, 0.8, 0], [0.05, 0.5, 0.03], [0.15, 0.32, 0.04], [0.6, 0.28, 0.12], [6.2, 0.28, 0.12], [6.71, 0.46, 0.03], [6.75, 0.78, 0]],
        plan: [[0, 0.93], [0.05, 0.98], [0.3, 1.0], [1.0, 1.012], [3.0, 1.005], [5.17, 1.012], [6.4, 1.01], [6.75, 0.99]],
        belt: [[1.8, 1.45], [3.4, 1.46], [4.2, 1.465]],
        waist: [[0.05, 1.05], [1.0, 1.1], [5.17, 1.12], [6.7, 1.12]],
        edge: [[0.05, 1.31], [1.0, 1.37], [1.8, 1.43], [4.2, 1.39], [6.72, 1.37]],
        sec: [[0, { tumble: 10, shoulder: 0.04, lowIn: 0.02, upIn: 0.02, crown: 0.025, topP: 3.5 }]],
        lines: [
            { y: [[0.1, 1.2], [2.0, 1.23], [4.5, 1.25], [6.65, 1.25]], d: 0.011, w: 0.02 },
            { y: [[1.5, 0.74], [3.8, 0.75]], d: 0.018, w: 0.03, kind: 'step', below: 0.22 },
        ],
        tops: [{ x: [0.2, 1.75], c: 0, w: 0.36, e: 0.08, d: 0.03, fade: 0.25 }],
        o: { bumperK: 6, flare: 0.014, haunch: 0, bowF: 0.025, cornerR: 0.09, cPillar: 0.14, hardEdge: true },
    },
    // Chevrolet Silverado (2019 crew cab), 5.885 x 2.063 x 1.92, wheelbase 3.745. A towering square nose, a flat
    // bonnet with two raised ridges, a high waist; the wheel arches cut square-topped; a crisp line along the top of
    // the doors running on along the bed.
    silverado: {
        top: [[0, 0.74, 0], [0.02, 1.1, 0.02], [0.05, 1.22, 0.03, 'nose'], [1.0, 1.27, 0.6], [1.8, 1.32, 0.05, 'cowl'],
            [2.45, 1.92, 0.15, 'roof0'], [3.8, 1.9, 0.1, 'roof1'], [3.86, 1.29, 0.03, 'deck'], [5.86, 1.285, 0.02, 'tail'], [5.875, 0.98, 0.02], [5.885, 0.72, 0]],
        bot: [[0, 0.74, 0], [0.05, 0.46, 0.03], [0.14, 0.3, 0.04], [0.6, 0.27, 0.12], [5.4, 0.27, 0.12], [5.85, 0.44, 0.03], [5.885, 0.72, 0]],
        plan: [[0, 0.95], [0.05, 0.995], [0.3, 1.02], [0.97, 1.03], [2.6, 1.022], [4.72, 1.03], [5.6, 1.028], [5.885, 1.0]],
        belt: [[1.78, 1.33], [3.0, 1.34], [3.85, 1.345]],
        waist: [[0.05, 1.0], [0.97, 1.05], [4.72, 1.07], [5.8, 1.07]],
        edge: [[0.05, 1.21], [0.97, 1.26], [1.78, 1.31], [3.86, 1.28], [5.86, 1.275]],
        sec: [[0, { tumble: 12, shoulder: 0.045, lowIn: 0.02, upIn: 0.02, crown: 0.025, topP: 3.5 }]],
        lines: [
            { y: [[0.1, 1.14], [2.0, 1.16], [4.0, 1.18], [5.8, 1.18]], d: 0.012, w: 0.02 },
            { y: [[1.45, 0.66], [3.3, 0.67]], d: 0.01, w: 0.03 },
        ],
        tops: [{ x: [0.2, 1.7], c: 0.32, w: 0.06, e: 0.06, d: 0.022, fade: 0.25 }],
        o: { bumperK: 6, flare: 0.012, haunch: 0, bowF: 0.03, cornerR: 0.1, cPillar: 0.14, hardEdge: true },
    },
    // Toyota RAV4 (2019), 4.6 x 1.855 x 1.685, wheelbase 2.69. Rugged and angular: a squared nose, a short flat bonnet,
    // a flat roof, a raked hatch; hard edges, a strong line at the top of the doors, squared arches with black
    // cladding.
    rav4: {
        top: [[0, 0.62, 0], [0.03, 0.9, 0.03], [0.08, 1.0, 0.04, 'nose'], [0.8, 1.04, 0.4], [1.5, 1.08, 0.06, 'cowl'],
            [2.32, 1.685, 0.22, 'roof0'], [4.12, 1.66, 0.18, 'roof1'], [4.5, 1.14, 0.05, 'deck'], [4.54, 0.96, 0.05, 'tail'], [4.58, 0.82, 0.04], [4.6, 0.64, 0]],
        bot: [[0, 0.62, 0], [0.06, 0.4, 0.04], [0.15, 0.26, 0.04], [0.6, 0.26, 0.12], [4.2, 0.26, 0.12], [4.52, 0.36, 0.04], [4.58, 0.5, 0.03], [4.6, 0.64, 0]],
        plan: [[0, 0.8], [0.07, 0.88], [0.3, 0.912], [0.92, 0.928], [2.3, 0.92], [3.61, 0.928], [4.3, 0.915], [4.6, 0.86]],
        belt: [[1.48, 1.09], [2.6, 1.1], [3.6, 1.13], [4.1, 1.16]],
        waist: [[0.07, 0.84], [0.92, 0.9], [3.61, 0.92], [4.55, 0.92]],
        edge: [[0.08, 0.99], [0.92, 1.03], [1.48, 1.07], [4.5, 1.13]],
        sec: [[0, { tumble: 18, shoulder: 0.045, lowIn: 0.03, upIn: 0.025, crown: 0.025, topP: 3.2 }]],
        lines: [
            { y: [[0.2, 0.96], [2.0, 0.99], [3.6, 1.02], [4.45, 1.05]], d: 0.011, w: 0.02 },
            { y: [[1.35, 0.52], [3.4, 0.55]], d: 0.012, w: 0.03, kind: 'step', below: 0.12 },
        ],
        o: { bumperK: 6, flare: 0.016, haunch: 0, bowF: 0.04, cornerR: 0.12, cPillar: 0.16, hardEdge: true },
    },
    // Honda CR-V (2023), 4.694 x 1.866 x 1.68, wheelbase 2.7. A calmer upright box: a tall flat nose, a long-ish
    // bonnet, a flat roof, the hatch upright; a straight shoulder line along the doors, plain sides.
    crv: {
        top: [[0, 0.64, 0], [0.03, 0.92, 0.03], [0.09, 1.0, 0.04, 'nose'], [0.85, 1.04, 0.45], [1.56, 1.08, 0.06, 'cowl'],
            [2.36, 1.68, 0.24, 'roof0'], [4.22, 1.655, 0.18, 'roof1'], [4.6, 1.13, 0.05, 'deck'], [4.64, 0.95, 0.05, 'tail'], [4.675, 0.82, 0.04], [4.694, 0.64, 0]],
        bot: [[0, 0.64, 0], [0.06, 0.42, 0.04], [0.15, 0.26, 0.04], [0.6, 0.26, 0.12], [4.3, 0.26, 0.12], [4.62, 0.36, 0.04], [4.675, 0.5, 0.03], [4.694, 0.64, 0]],
        plan: [[0, 0.8], [0.07, 0.88], [0.3, 0.915], [0.93, 0.932], [2.3, 0.926], [3.63, 0.933], [4.4, 0.92], [4.694, 0.86]],
        belt: [[1.54, 1.09], [2.6, 1.1], [3.6, 1.12], [4.15, 1.14]],
        waist: [[0.07, 0.84], [0.93, 0.9], [3.63, 0.92], [4.62, 0.92]],
        edge: [[0.09, 0.99], [0.93, 1.03], [1.54, 1.07], [4.6, 1.12]],
        sec: [[0, { tumble: 18, shoulder: 0.045, lowIn: 0.03, upIn: 0.035, crown: 0.03 }]],
        lines: [{ y: [[0.2, 0.97], [2.0, 1.0], [3.6, 1.02], [4.55, 1.03]], d: 0.008, w: 0.02 }],
        o: { bumperK: 6, flare: 0.012, haunch: 0, bowF: 0.05, cornerR: 0.15, cPillar: 0.18 },
    },
    // Tesla Model 3 (2020), 4.694 x 1.85 x 1.443, wheelbase 2.875. Smooth and soft: a low round nose with no grille,
    // the screen far forward running on into one glass roof that falls to a short high deck; almost no lines, a
    // soft swelling over each wheel.
    model3: {
        top: [[0, 0.5, 0], [0.06, 0.64, 0.06], [0.18, 0.7, 0.06, 'nose'], [0.8, 0.8, 0.5], [1.4, 0.9, 0.08, 'cowl'],
            [2.25, 1.443, 0.45, 'roof0'], [3.0, 1.42, 0.6, 'roof1'], [4.06, 1.055, 0.14, 'deck'], [4.64, 1.06, 0.03, 'tail'], [4.67, 0.88, 0.05], [4.694, 0.6, 0]],
        bot: [[0, 0.5, 0], [0.06, 0.3, 0.05], [0.16, 0.16, 0.04], [0.6, 0.17, 0.12], [4.3, 0.17, 0.12], [4.6, 0.3, 0.04], [4.68, 0.44, 0.03], [4.694, 0.6, 0]],
        plan: [[0, 0.6], [0.1, 0.78], [0.35, 0.88], [0.84, 0.918], [2.2, 0.91], [3.72, 0.92], [4.4, 0.9], [4.694, 0.78]],
        belt: [[1.38, 0.92], [2.4, 0.95], [3.4, 1.0], [3.9, 1.02]],
        waist: [[0.1, 0.56], [0.84, 0.66], [3.72, 0.74], [4.64, 0.76]],
        edge: [[0.18, 0.69], [0.84, 0.79], [1.38, 0.885], [4.06, 1.04], [4.64, 1.045]],
        sec: [[0, { tumble: 30, shoulder: 0.05, lowIn: 0.05, upIn: 0.07, crown: 0.035, topP: 2 }]],
        lines: [{ y: [[2.9, 0.72], [3.7, 0.78], [4.5, 0.8]], d: 0.01, w: 0.06, kind: 'step', below: 0.2 }],
        o: { bumperK: 6, flare: 0.008, haunch: 0, bowF: 0.1, cornerR: 0.22, cPillar: 0.45, glassRoof: true },
    },
    // Toyota Prius (2023), 4.6 x 1.78 x 1.43, wheelbase 2.75. A low sleek wedge: a very low pointed nose, the screen
    // raked almost flat from far forward to the roof's peak, one long falling roof to a cut-off tail with the hatch;
    // a crease climbing from the front wheel to the tail.
    prius: {
        pointed: true,
        top: [[0, 0.46, 0], [0.06, 0.6, 0.05], [0.18, 0.68, 0.05, 'nose'], [0.8, 0.79, 0.5], [1.28, 0.88, 0.08, 'cowl'],
            [2.38, 1.43, 0.5, 'roof0'], [2.78, 1.42, 0.6, 'roof1'], [4.26, 1.07, 0.12, 'deck'], [4.55, 1.06, 0.03, 'tail'], [4.58, 0.88, 0.04], [4.6, 0.6, 0]],
        bot: [[0, 0.46, 0], [0.06, 0.28, 0.04], [0.16, 0.16, 0.04], [0.6, 0.17, 0.12], [4.25, 0.17, 0.12], [4.53, 0.3, 0.04], [4.59, 0.44, 0.03], [4.6, 0.6, 0]],
        plan: [[0, 0.56], [0.12, 0.76], [0.35, 0.85], [0.95, 0.885], [2.3, 0.88], [3.7, 0.89], [4.3, 0.875], [4.6, 0.78]],
        belt: [[1.26, 0.9], [2.4, 0.94], [3.4, 1.0], [4.0, 1.04]],
        waist: [[0.12, 0.54], [0.95, 0.66], [3.7, 0.76], [4.55, 0.78]],
        edge: [[0.18, 0.67], [0.95, 0.78], [1.26, 0.87], [4.26, 1.055], [4.55, 1.045]],
        sec: [[0, { tumble: 28, shoulder: 0.05, lowIn: 0.04, upIn: 0.05, crown: 0.03 }]],
        lines: [
            { y: [[0.3, 0.7], [1.5, 0.76], [3.0, 0.84], [4.5, 0.9]], d: 0.008, w: 0.022 },
            { y: [[1.35, 0.4], [2.6, 0.44], [3.4, 0.52]], d: 0.01, w: 0.03 },
        ],
        o: { bumperK: 6, flare: 0.01, haunch: 0, bowF: 0.1, cornerR: 0.2, cPillar: 0.4 },
    },
    // Porsche 911 Carrera S (2020, 992), 4.519 x 1.852 x 1.3, wheelbase 2.45. The flyline: one curve from the top of
    // the screen to the tail; the front wings standing high with the upright lamps, the lid low between them; a
    // narrow waist at the doors and broad hips over the rear wheels; the engine behind.
    p911: {
        pointed: true,
        top: [[0, 0.46, 0], [0.05, 0.56, 0.05], [0.16, 0.62, 0.05, 'nose'], [0.8, 0.74, 0.4], [1.42, 0.88, 0.07, 'cowl'],
            [2.2, 1.3, 0.35, 'roof0'], [2.5, 1.295, 0.5, 'roof1'], [3.6, 1.1, 0.6], [4.15, 0.975, 0.2, 'deck'], [4.47, 0.965, 0.03, 'tail'], [4.5, 0.8, 0.04], [4.519, 0.55, 0]],
        bot: [[0, 0.46, 0], [0.06, 0.28, 0.04], [0.15, 0.16, 0.04], [0.6, 0.17, 0.12], [4.1, 0.17, 0.12], [4.45, 0.3, 0.04], [4.51, 0.42, 0.03], [4.519, 0.55, 0]],
        plan: [[0, 0.6], [0.1, 0.78], [0.4, 0.875], [0.9, 0.9], [1.8, 0.875], [2.6, 0.89], [3.35, 0.926], [4.0, 0.915], [4.519, 0.8]],
        belt: [[1.4, 0.9], [2.2, 0.93], [2.9, 0.97]],
        waist: [[0.1, 0.5], [0.9, 0.6], [2.2, 0.58], [3.35, 0.68], [4.45, 0.7]],
        edge: [[0.16, 0.62], [0.6, 0.72], [0.9, 0.76], [1.4, 0.87], [4.15, 0.96], [4.47, 0.955]],
        sec: [[0, { tumble: 32, shoulder: 0.06, lowIn: 0.05, upIn: 0.06, crown: 0.035, topP: 2.2 }], [2.6, { shoulder: 0.1 }], [3.4, { shoulder: 0.16 }]],
        lines: [{ y: [[2.3, 0.66], [3.0, 0.72], [3.6, 0.78], [4.4, 0.78]], d: 0.016, w: 0.04, kind: 'step', below: 0.2 }],
        tops: [{ x: [0.2, 1.35], c: 0, w: 0.4, e: 0.12, d: -0.035, fade: 0.2 }],
        o: { bumperK: 6, flare: 0.01, haunch: 0, bowF: 0.1, cornerR: 0.22, cPillar: 0.4 },
    },
    // Nissan GT-R (2017, R35), 4.71 x 1.895 x 1.37, wheelbase 2.78. Chunky and hard-edged: a tall blunt nose, a
    // bonnet with two raised ridges, a thick roof with the C-pillar's kink, a high square tail; the vents behind the
    // front wheels, crisp lines along the sides, bulging rear haunches.
    gtr: {
        top: [[0, 0.56, 0], [0.04, 0.72, 0.04], [0.1, 0.8, 0.04, 'nose'], [0.9, 0.9, 0.5], [1.76, 1.0, 0.07, 'cowl'],
            [2.5, 1.37, 0.28, 'roof0'], [3.1, 1.35, 0.35, 'roof1'], [4.15, 1.075, 0.1, 'deck'], [4.68, 1.08, 0.02, 'tail'], [4.69, 0.9, 0.03], [4.71, 0.6, 0]],
        bot: [[0, 0.56, 0], [0.05, 0.32, 0.04], [0.14, 0.16, 0.04], [0.6, 0.17, 0.12], [4.25, 0.17, 0.12], [4.6, 0.3, 0.04], [4.69, 0.44, 0.03], [4.71, 0.6, 0]],
        plan: [[0, 0.66], [0.08, 0.8], [0.3, 0.9], [0.95, 0.93], [2.0, 0.918], [2.9, 0.925], [3.73, 0.947], [4.4, 0.93], [4.71, 0.84]],
        belt: [[1.74, 1.0], [2.5, 1.02], [3.3, 1.06], [3.8, 1.075]],
        waist: [[0.08, 0.62], [0.95, 0.72], [2.6, 0.7], [3.73, 0.8], [4.65, 0.8]],
        edge: [[0.1, 0.79], [0.95, 0.89], [1.74, 0.985], [4.15, 1.06], [4.68, 1.065]],
        sec: [[0, { tumble: 30, shoulder: 0.06, lowIn: 0.04, upIn: 0.05, crown: 0.03 }], [3.4, { shoulder: 0.11 }]],
        lines: [
            { y: [[0.25, 0.8], [1.2, 0.84], [2.2, 0.82]], d: 0.01, w: 0.022 },
            { y: [[2.3, 0.72], [3.0, 0.78], [3.7, 0.84], [4.6, 0.85]], d: 0.02, w: 0.025, kind: 'step', below: 0.2 },
            { y: [[1.3, 0.44], [2.5, 0.45], [3.2, 0.5]], d: 0.009, w: 0.03 },
        ],
        tops: [{ x: [0.25, 1.65], c: 0.3, w: 0.05, e: 0.05, d: 0.02, fade: 0.25 }],
        pockets: [{ x0: 1.32, x1: 1.5, y0: 0.56, y1: 0.76, lean: 0.06, d: 0.02, e: 0.02, dark: true }],
        o: { bumperK: 6, flare: 0.012, haunch: 0, bowF: 0.06, cornerR: 0.14, cPillar: 0.55, crease: true },
    },
};

// Put a body definition on a profile: the generator's named heights and places follow from its tagged points.
export function applyBody(P) {
    let D = BODY[P.id];
    if (!D) return P;
    if (typeof D === 'string') D = BODY[D];          // the same body as another model (a police version)
    // a square-faced car's plan is nearly full width right up to the face: the corners are rounded by the plan's sweep
    // (carshape.js bend), and a plan that narrowed early as well left the bumper's lower corners bulging past the lamps
    if (!D.pointed && !D._full) {
        const ref = Math.max(...D.plan.filter((q) => q[0] > 0.6 && q[0] < 1.4).map((q) => q[1]));
        D.plan = D.plan.map(([x, hw]) => [x, x < 0.4 ? Math.max(hw, ref * Math.min(0.985, 0.87 + 0.3 * x / 0.4)) : hw]);
        D._full = true;
    }
    if (D.o) Object.assign(P, D.o);
    const t = {};
    for (const p of D.top) if (p[3]) t[p[3]] = p;
    const first = D.top[0], last = D.top[D.top.length - 1];
    P.tipH = first[1]; P.lean = t.nose[0]; P.noseH = t.nose[1];
    P.cowl = t.cowl[0]; P.cowlH = t.cowl[1];
    P.H = Math.max(...D.top.map((p) => p[1]));
    P.ws = deg(Math.atan2(P.H - P.cowlH, t.roof0[0] - P.cowl));
    P.roofEnd = t.roof1[0]; P.roofDrop = P.H - t.roof1[1];
    P.rw = deg(Math.atan2(t.roof1[1] - t.deck[1], Math.max(0.02, t.deck[0] - t.roof1[0])));
    P.deckH = t.deck[1]; P.tailH = t.tail[1]; P.tailLean = Math.max(0.012, P.L - t.tail[0]); P.tailTip = last[1];
    if (D.belt) { P.beltF = D.belt[0][1]; P.beltR = D.belt[D.belt.length - 1][1]; }
    P.body = D;
    return P;
}

// ------------------------------------------------------------------ (round 28) common US models added
// A new model's body starts from the reworked body nearest to it in kind (a three-row SUV from the Explorer, a
// boxy one from the Tahoe, a compact crossover from the CR-V or RAV4, a pickup from the F-150 or Silverado) and is
// moved onto its own published sizes: the front overhang, the wheelbase and the rear overhang each stretched to
// fit, heights and widths scaled; then its own changes (nose height, roof end, window line, creases) on top.
const BASEDIM = {      // [length, width, height, wheelbase, front overhang] of the bodies new ones start from
    explorer: [5.05, 2.004, 1.775, 3.025, 0.93], tahoe: [5.352, 2.058, 1.927, 3.071, 0.98], crv: [4.694, 1.866, 1.68, 2.7, 0.93], rav4: [4.6, 1.855, 1.685, 2.69, 0.92],
    pickup: [5.885, 2.03, 1.96, 3.69, 0.95], silverado: [5.885, 2.063, 1.92, 3.745, 0.97], corolla: [4.63, 1.78, 1.435, 2.7, 0.94],
};
function derive(base, [L, W, H, wb, fo], own = {}) {
    const B = BODY[base], [L0, W0, H0, wb0, fo0] = BASEDIM[base];
    const ro = L - fo - wb, ro0 = L0 - fo0 - wb0;
    const mx = (x) => (x <= fo0 ? x * fo / fo0 : x <= fo0 + wb0 ? fo + (x - fo0) * wb / wb0 : fo + wb + (x - fo0 - wb0) * ro / ro0);
    const ky = H / H0, kw = W / W0;
    const pt = (p) => [mx(p[0]), p[1] * ky, ...p.slice(2)];
    const xy = (list) => list && list.map((p) => [mx(p[0]), p[1] * ky]);
    const D = {
        top: B.top.map(pt), bot: B.bot && B.bot.map(pt), plan: B.plan.map((p) => [mx(p[0]), p[1] * kw]), belt: xy(B.belt), waist: xy(B.waist), edge: xy(B.edge),
        sec: B.sec && B.sec.map(([x, v]) => [mx(x), v]), lines: (B.lines || []).map((l) => ({ ...l, y: xy(l.y) })),
        tops: (B.tops || []).map((t) => ({ ...t, x: [mx(t.x[0]), mx(t.x[1])] })), o: { ...(B.o || {}) }, from: base,
    };
    for (const [k, v] of Object.entries(own)) D[k] = typeof v === 'function' ? v(D) : k === 'o' ? { ...D.o, ...v } : v;
    return D;
}
// move tagged points of the upper line: { tag: [x, y] } (either may be null to keep it)
const retop = (moves) => (D) => D.top.map((p) => (p[3] && moves[p[3]] ? [moves[p[3]][0] ?? p[0], moves[p[3]][1] ?? p[1], p[2], p[3]] : p));
Object.assign(BODY, {
    // Toyota Highlander (2020): a smooth three-row SUV, the roof falling a little to a raked hatch, flared rear arches
    highlander: derive('explorer', [4.95, 1.93, 1.73, 2.85, 0.96], { top: retop({ roof1: [4.5, 1.69], deck: [4.9, 1.18] }) }),
    // Honda Pilot (2023): squarer, a long flat roof, an upright tail
    pilot: derive('explorer', [5.08, 2.0, 1.81, 2.89, 1.0], { o: { hardEdge: true } }),
    // Chevrolet Traverse (2018): long and low for a three-row SUV, a long flat bonnet
    traverse: derive('explorer', [5.19, 2.0, 1.8, 3.07, 0.98]),
    // Kia Telluride (2020): a tall upright box, a flat bonnet, a near-vertical face, a squared tail
    telluride: derive('tahoe', [5.0, 1.99, 1.75, 2.9, 0.98], { o: { hardEdge: true } }),
    // GMC Yukon (2021): the Tahoe's body under a taller, squarer face
    yukon: derive('tahoe', [5.34, 2.06, 1.94, 3.07, 0.98]),
    // Jeep Grand Wagoneer (2022): the biggest box, a long flat bonnet, a very upright face
    wagoneer: derive('tahoe', [5.45, 2.12, 1.92, 3.12, 1.0], { o: { hardEdge: true } }),
    // Hyundai Santa Fe (2021): squared shoulders, a short bonnet
    santafe: derive('rav4', [4.79, 1.9, 1.71, 2.77, 0.95]),
    // Jeep Cherokee (2019): compact, a rounded tall nose, a raked rear window
    cherokee: derive('rav4', [4.62, 1.86, 1.68, 2.7, 0.95], { o: { hardEdge: false } }),
    // Subaru Forester (2019): upright and boxy, a tall glasshouse
    forester: derive('rav4', [4.625, 1.815, 1.73, 2.67, 0.93], { belt: (D) => D.belt.map(([x, y]) => [x, y - 0.03]) }),
    // Hyundai Tucson (2022): a crossover with sharp creases, a raked rear pillar
    tucson: derive('crv', [4.63, 1.87, 1.66, 2.76, 0.92]),
    // Kia Sportage (2023): long, low-roofed crossover with a sloping roof at the rear
    sportage: derive('crv', [4.66, 1.865, 1.66, 2.755, 0.93], { top: retop({ roof1: [4.0, 1.62], deck: [4.55, 1.12] }) }),
    // Nissan Rogue (2021): a rounded crossover, a floating roof
    rogue: derive('crv', [4.65, 1.84, 1.69, 2.71, 0.95]),
    // Chevrolet Equinox (2018): a smooth crossover with a falling roof
    equinox: derive('crv', [4.65, 1.84, 1.66, 2.725, 0.93], { top: retop({ roof1: [4.05, 1.62], deck: [4.55, 1.1] }) }),
    // Ford Escape (2020): low and rounded, a long sloping bonnet
    escape: derive('crv', [4.59, 1.88, 1.68, 2.71, 0.92]),
    // Mazda CX-5 (2017): a long bonnet, the cabin set back, a sloping tail
    cx5: derive('crv', [4.55, 1.84, 1.68, 2.7, 0.92], { top: retop({ cowl: [1.66, null], roof1: [3.95, 1.64], deck: [4.47, 1.12] }) }),
    // Toyota Tundra (2022 CrewMax): the biggest Toyota pickup, a towering face
    tundra: derive('pickup', [5.93, 2.04, 1.98, 3.7, 0.98]),
    // GMC Sierra (2019): the Silverado's body under a taller, squarer face
    sierra: derive('silverado', [5.89, 2.06, 1.92, 3.745, 0.97]),
    // Ford Maverick (2022): a small unibody pickup, a short bed, a lower nose
    maverick: derive('pickup', [5.07, 1.84, 1.745, 3.076, 0.92], { top: retop({ roof1: [3.52, null], deck: [3.57, null] }) }),      // (a crew cab on a short bed)
    // Nissan Sentra (2020): a low compact saloon with a fast roof
    sentra: derive('corolla', [4.64, 1.82, 1.45, 2.71, 0.93]),
});
