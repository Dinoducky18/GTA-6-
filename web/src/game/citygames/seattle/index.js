// Seattle's own activities (round 30): see ../index.js for the shape of an activity.
//   sea_ferry    "Ferry Race": by boat from the water off the ferry terminal, round Harbor Island and back, gate to gate,
//                the gates laid by rule round the island's shore (./ferry.js)
//   sea_hill     "Hill Bomb": a downhill time trial from the lookout on top of Queen Anne, past the needle tower and the
//                market, down to the ferry terminal on the waterfront, along the quickest roads (./runs.js)
//   sea_fish     "Fish Run": on foot from the market's fish counter, four orders to four street corners up and down the
//                hill round the market, and back to the counter (./runs.js)
// Every place is found by rule (a landmark by its id, the road graph, the water's edge); nothing is a coordinate.
import { ferryRace } from './ferry.js';
import { hillBomb, fishRun } from './runs.js';

export default function install(CG, game) {
    CG.add(ferryRace(CG, game));
    CG.add(hillBomb(CG, game));
    CG.add(fishRun(CG, game));
}
