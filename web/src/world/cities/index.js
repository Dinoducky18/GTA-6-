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
import pinecrest from './pinecrest/index.js';
import redmesa from './redmesa/index.js';
import gullisles from './gullisles/index.js';
import millbrook from './millbrook/index.js';
import capeharbor from './capeharbor/index.js';

const ALL = { newyork, atlanta, losangeles, lasvegas, houston, chicago, sanfrancisco, neworleans, seattle, pinecrest, redmesa, gullisles, millbrook, capeharbor };
export const CITY_WORLD = ALL[CITY] || { landmarks: {} };
