// Houston's own activities (round 23): see ../index.js for the shape of an activity.
//   hou_loop      "Loop Run": a time trial on the freeways from Downtown out to Uptown, round to the stadium park and
//                 back, laid along the quickest roads (the freeways, wherever they are quicker) (./runs.js)
//   hou_barrels   "Barrel Pattern": the rodeo's cloverleaf at the old dome, driven: round three barrels set at three
//                 junctions near the grounds and back over the line, clean and quick (./runs.js)
//   hou_trail     "Bayou Trail Run": on foot along the trail on the bank of Buffalo Bayou, gate to gate (./trail.js)
// Every place is found by rule (a landmark by its id, the road graph, the water's edge); nothing is a coordinate.
import { loopRun, barrelPattern } from './runs.js';
import { trailRun } from './trail.js';

export default function install(CG, game) {
    CG.add(loopRun(CG, game));
    CG.add(barrelPattern(CG, game));
    CG.add(trailRun(CG, game));
}
