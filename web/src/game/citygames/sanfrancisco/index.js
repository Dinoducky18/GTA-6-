// San Francisco's own activities (round 30): see ../index.js for the shape of an activity.
//   sf_hillclimb  "Hill Climb": a time trial from the wharf straight over Nob Hill, Russian Hill and Telegraph Hill and
//                 back down, laid along the quickest roads (./runs.js)
//   sf_bridges    "Bridge to Bridge": from the middle of the red bridge along the waterfront to the ferry hall and out
//                 onto the bay span (./runs.js)
//   sf_crooked    "Crooked Street": on foot down the crooked street, bend by bend, and back up (./crooked.js)
// Every place is found by rule (a landmark by its id, the road graph, the street's own bends); nothing is a coordinate.
import { hillClimb, bridgeToBridge } from './runs.js';
import { crookedRun } from './crooked.js';

export default function install(CG, game) {
    CG.add(hillClimb(CG, game));
    CG.add(bridgeToBridge(CG, game));
    CG.add(crookedRun(CG, game));
}
