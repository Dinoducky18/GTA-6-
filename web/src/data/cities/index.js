// The registry of cities (round 21): one module per city in this folder, each a plain description
// (docs/ADDING-A-CITY.md). Every city is listed here already, so that a round that fills one in
// touches only that city's own files.
import { CITY, CITY_IDS, CITYMAP } from '../../core/city.js';
import miami from './miami.js';
import newyork from './newyork.js';
import atlanta from './atlanta.js';
import losangeles from './losangeles.js';
import lasvegas from './lasvegas.js';
import houston from './houston.js';
import chicago from './chicago.js';
import sanfrancisco from './sanfrancisco.js';
import neworleans from './neworleans.js';
import seattle from './seattle.js';
// (round 31) the regions of the Content pack: their map data is in the pack only
import pinecrest from './pinecrest.js';
import redmesa from './redmesa.js';
import gullisles from './gullisles.js';
import millbrook from './millbrook.js';
import capeharbor from './capeharbor.js';

export const CITIES = { miami, newyork, atlanta, losangeles, lasvegas, houston, chicago, sanfrancisco, neworleans, seattle, pinecrest, redmesa, gullisles, millbrook, capeharbor };
export const cityList = () => CITY_IDS.map((id) => CITIES[id]);
// the city this page plays
export const CITY_DEF = CITIES[CITY];
export { CITY, CITYMAP };

// metres per degree of longitude and latitude at the middle of an area (the converter uses the same)
export function metresPerDegree(area) {
    const p = (area.s + area.n) / 2 * Math.PI / 180;
    return [111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p), 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p)];
}

// the police force's name as the player reads it (Miami: what it always was)
export const POLICE_NAME = CITYMAP ? (CITY_DEF.police || `${CITY_DEF.name} Police`) : 'Miami-Dade Police';
export const CITY_NAME = CITYMAP ? CITY_DEF.name : 'Miami';
