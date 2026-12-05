// Atlanta's own activities (round 22): see ../index.js for the shape of an activity.
//   atl_series   "Perimeter Series": four street races on the county roads, a medal a race and points for the
//                series (./series.js)
//   atl_filmset  "Picture Car": drive the hero car for a film crew, three takes of marks on their cues (./filmset.js)
// ./roads.js lays their routes along the road graph.
import { perimeterSeries } from './series.js';
import { pictureCar } from './filmset.js';

export default function install(CG, game) {
    CG.add(perimeterSeries(CG, game));
    CG.add(pictureCar(CG, game));
}
