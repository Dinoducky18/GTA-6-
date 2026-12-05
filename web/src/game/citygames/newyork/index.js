// New York's own activities (round 22): see ../index.js for the shape of an activity.
//   ny_cab      "Bridge Fares": a yellow-cab shift of five fares, every one across an East River bridge (./cab.js)
//   ny_courier  "Midtown Courier": six drops through Midtown on foot or on two wheels (./courier.js)
import { cabFares } from './cab.js';
import { midtownCourier } from './courier.js';

export default function install(CG, game) {
    CG.add(cabFares(CG, game));
    CG.add(midtownCourier(CG, game));
}
