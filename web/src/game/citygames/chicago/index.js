// Chicago's own activities (round 30): see ../index.js for the shape of an activity.
//   chi_lakeshore  "Lake Shore Run": a time trial down the lake from the north beach past the pier and the big park to
//                  the stadium on the museum point, laid along the quickest roads (the drive by the water) (./drives.js)
//   chi_bridges    "River Bridges": over four of the river's bridges one after another, bank to bank (./drives.js)
//   chi_platform   "Beat the Train": on foot under the elevated loop, two stations round, gate to gate (./dash.js)
// Every place is found by rule (a landmark by its id, the road graph, the river's crossings, the loop's own line);
// nothing is a coordinate.
import { lakeShore, riverBridges } from './drives.js';
import { platformDash } from './dash.js';

export default function install(CG, game) {
    CG.add(lakeShore(CG, game));
    CG.add(riverBridges(CG, game));
    CG.add(platformDash(CG, game));
}
