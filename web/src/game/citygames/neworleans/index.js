// New Orleans' own activities (round 30): see ../index.js for the shape of an activity.
//   nola_secondline  "Second Line": on foot behind the brass band, from Congo Square round the old quarter's streets to
//                    the cathedral square, gate to gate (./runs.js)
//   nola_streetcar   "Streetcar Chase": a drive down Saint Charles Avenue under the oaks along the streetcar's line,
//                    gate to gate (./runs.js)
//   nola_levee       "Levee Run": on foot along the levee by the river, gate to gate (./runs.js)
// Every place is found by rule (a landmark by its id, the road graph, an avenue by its name, the water's edge); nothing is
// a coordinate.
import { secondLine, streetcarChase, leveeRun } from './runs.js';

export default function install(CG, game) {
    CG.add(secondLine(CG, game));
    CG.add(streetcarChase(CG, game));
    CG.add(leveeRun(CG, game));
}
