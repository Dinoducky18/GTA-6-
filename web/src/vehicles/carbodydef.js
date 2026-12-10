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
        sec: [[0, { tumble: 32, shoulder: 0.05, lowIn: 0.045, upIn: 0.06, crown: 0.03, topP: 2.5 }], [1.9, { shoulder: 0.05 }], [2.8, { tumble: 36, shoulder: 0.09 }], [3.7, { tumble: 40, shoulder: 0.13, upIn: 0.075 }]],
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
        o: { sideIntake: false, bumperK: 6, flare: 0.01, haunch: 0, fenderPeak: 0, bowF: 0.1, cornerR: 0.22, cPillar: 0.35 },
    },
};

// Put a body definition on a profile: the generator's named heights and places follow from its tagged points.
export function applyBody(P) {
    let D = BODY[P.id];
    if (!D) return P;
    if (typeof D === 'string') D = BODY[D];          // the same body as another model (a police version)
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
