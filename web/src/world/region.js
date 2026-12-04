// The real-map region of the city being played, under neutral names (round 21). The code lives in
// world/miami/ (it was written for the Miami quarter and Miami must stay exactly as it is); in every
// other city the same module lays that city's map (data/cities/<id>.js, models/cities/<id>.bin.gz)
// into the middle of the world. New code should import from here.
// (plain imports and exports: the game's bundler does not take `export ... from`)
import { AREA as _AREA, KX as _KX, KZ as _KZ, MIAMI, toGame as _toGame, inMiami, MIAMI_DISTRICTS, MIAMI_D0, cityWaterName as _cityWaterName } from './miami/consts.js';
import { loadMiami, LC as _LC } from './miami/region.js';
import { CITY as _CITY, CITYMAP as _CITYMAP, CITY_DEF as _CITY_DEF, CITIES as _CITIES, cityList as _cityList } from '../data/cities/index.js';

export const AREA = _AREA, KX = _KX, KZ = _KZ, REGION = MIAMI, REGION_DISTRICTS = MIAMI_DISTRICTS, REGION_D0 = MIAMI_D0, LC = _LC;
export const toGame = _toGame, inRegion = inMiami, cityWaterName = _cityWaterName, loadRegion = loadMiami;
export const CITY = _CITY, CITYMAP = _CITYMAP, CITY_DEF = _CITY_DEF, CITIES = _CITIES, cityList = _cityList;
// real place to game position and back
export const toLatLon = (x, z) => [AREA.n - (z - MIAMI.z0) / KZ, AREA.w + (x - MIAMI.x0) / KX];
