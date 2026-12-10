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
        sec: [[0, { tumble: 36, shoulder: 0.05, lowIn: 0.05, upIn: 0.065, crown: 0.03, topP: 2.6 }], [1.9, { shoulder: 0.05 }], [2.7, { tumble: 40, shoulder: 0.1 }], [3.6, { upIn: 0.08, tumble: 44, shoulder: 0.15 }]],
        lines: [
            { y: [[0.22, 0.79], [1.0, 0.815], [1.9, 0.8], [2.3, 0.78]], d: 0.009, w: 0.028 },                         // the front wing's crease from the lamp
            { y: [[2.15, 0.7], [2.9, 0.775], [3.6, 0.845], [4.55, 0.86]], d: 0.024, w: 0.03, kind: 'step', below: 0.22 },  // the rear haunch
            { y: [[1.25, 0.43], [2.4, 0.4], [3.15, 0.46]], d: 0.014, w: 0.06, kind: 'groove' },                         // the lower door sculpting
        ],
        tops: [{ x: [0.25, 1.75], c: 0, w: 0.26, e: 0.14, d: 0.018, fade: 0.3 }],
        o: { bumperK: 6, lip: false, flare: 0.01, haunch: 0, bowF: 0.05, cornerR: 0.13, bowR: 0.05, cornerRT: 0.12 },
    },
};

// Put a body definition on a profile: the generator's named heights and places follow from its tagged points.
export function applyBody(P) {
    const D = BODY[P.id];
    if (!D) return P;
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
