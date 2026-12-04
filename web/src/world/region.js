// The real-map region of the city being played, under neutral names (round 21). The code lives in
// world/miami/ (it was written for the Miami quarter and Miami must stay exactly as it is); in every
// other city the same module lays that city's map (data/cities/<id>.js, models/cities/<id>.bin.gz)
// into the middle of the world. New code should import from here.
export { AREA, KX, KZ, MIAMI as REGION, toGame, inMiami as inRegion, MIAMI_DISTRICTS as REGION_DISTRICTS, MIAMI_D0 as REGION_D0, cityWaterName } from './miami/consts.js';
export { loadMiami as loadRegion, LC } from './miami/region.js';
export { CITY, CITYMAP, CITY_DEF, CITIES, cityList } from '../data/cities/index.js';
// real place to game position and back
import { AREA, KX, KZ, MIAMI } from './miami/consts.js';
export const toLatLon = (x, z) => [AREA.n - (z - MIAMI.z0) / KZ, AREA.w + (x - MIAMI.x0) / KX];
