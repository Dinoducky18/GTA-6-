// Each city's own running pieces (round 21): world/cities/<id>/runtime.js, for a city that has one. This is the
// browser-side twin of world/cities/index.js: that file (and everything it imports) must load in node.js for the
// tests and so cannot import three.js; a city's meshes, moving parts and games live behind this one instead.
// A city's module exports  default { install(game) }  : called once when the game is installed (game/cities.js
// installCities); what it returns, if anything, is added to the game's systems and updated every frame.
// A city that has one adds its import line and its entry here (one line each; a city that needs none is not listed).
import { CITY } from '../../core/city.js';
import chicago from './chicago/runtime.js';
import lasvegas from './lasvegas/runtime.js';
import losangeles from './losangeles/runtime.js';
import neworleans from './neworleans/runtime.js';
import newyork from './newyork/runtime.js';
import sanfrancisco from './sanfrancisco/runtime.js';
import seattle from './seattle/runtime.js';
import regions from './regions/runtime.js';      // (round 31: the Content pack regions share one: chairlift cables)

const ALL = { chicago, lasvegas, losangeles, neworleans, newyork, sanfrancisco, seattle, pinecrest: regions, redmesa: regions, gullisles: regions, millbrook: regions, capeharbor: regions };
export const CITY_RUNTIME = ALL[CITY] || null;
