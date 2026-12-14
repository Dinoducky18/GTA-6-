// Each city's own world pieces (round 21): world/cities/<id>/index.js. Every city is listed here
// already, so a round that fills one in touches only its own folder.
import { CITY } from '../../core/city.js';
import newyork from './newyork/index.js';
import atlanta from './atlanta/index.js';
import losangeles from './losangeles/index.js';
import lasvegas from './lasvegas/index.js';
import houston from './houston/index.js';
import chicago from './chicago/index.js';
import sanfrancisco from './sanfrancisco/index.js';
import neworleans from './neworleans/index.js';
import seattle from './seattle/index.js';

const ALL = { newyork, atlanta, losangeles, lasvegas, houston, chicago, sanfrancisco, neworleans, seattle };
export const CITY_WORLD = ALL[CITY] || { landmarks: {} };
