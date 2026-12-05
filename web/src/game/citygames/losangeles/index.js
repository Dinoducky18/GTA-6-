// Los Angeles: the city's own activities (round 22). See ../index.js for the shape of an activity.
//   la_hillclimb   a timed climb by car from the basin up to the Griffith Observatory (./hillclimb.js)
//   la_stunts      five clean jumps in the hills against the clock (./stunts.js)
//   la_paparazzi   five photographs of a film star's car before it reaches its hotel (./paparazzi.js)
// Every place is found by rule (a kind of district, a landmark, the map's ramps, the road graph, heights).
import { hillclimb } from './hillclimb.js';
import { stunts } from './stunts.js';
import { paparazzi } from './paparazzi.js';

export default function install(CG, game) {
    CG.add(hillclimb(CG, game));
    CG.add(stunts(CG, game));
    CG.add(paparazzi(CG, game));
}
