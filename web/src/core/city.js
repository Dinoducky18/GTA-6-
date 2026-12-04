// Which city this page is playing (round 21). One city is loaded at a time: its map is the whole world.
// The choice is made before any of the game's code runs (like the edition, core/edition.js), so every
// module can read it as a constant; changing city stores the new choice and reloads the page
// (chooseCity below: it works from file://, in the desktop app and over http, and nothing is torn down).
//
//   where the choice comes from, first that is set:
//     globalThis.__NH_FORCE_CITY   node.js tests, before the game's modules are imported
//     ?city=<id> in the address    the reload after a flight or the title screen's chooser; the tests
//     localStorage 'sbs.city'      what was chosen last time
//     'miami'                      the default: the game exactly as it was before the cities
//   The Light and Mini editions are Miami only, whatever is asked for.
//
// This file imports nothing (core/settings.js and the workers read it).

// every city the game knows, in the order the chooser shows them (data/cities/<id>.js describes each)
export const CITY_IDS = ['miami', 'newyork', 'atlanta', 'losangeles', 'houston', 'lasvegas'];
const KEY = 'sbs.city';

function edition() {
    return (typeof window !== 'undefined' && window.__NH_EDITION) || (typeof self !== 'undefined' && self.__NH_EDITION) || 'full';
}
// can this edition leave Miami? (Full, HD and the tests' lite build)
export const CITIES_ON = (() => { const e = edition(); return e === 'full' || e === 'hd' || e === 'lite'; })();

function pick() {
    try {
        if (typeof globalThis !== 'undefined' && globalThis.__NH_FORCE_CITY) return String(globalThis.__NH_FORCE_CITY);
        if (!CITIES_ON) return 'miami';
        if (typeof self !== 'undefined' && self.__NH_CITY) return String(self.__NH_CITY);      // (a worker: carprebuild.js passes it on)
        if (typeof location !== 'undefined') { const m = /[?&]city=([a-z]+)(&|$)/.exec(location.search || ''); if (m) return m[1]; }
        if (typeof window !== 'undefined' && window.localStorage) { const v = window.localStorage.getItem(KEY); if (v) return String(v); }
    } catch (e) { /* storage refused: Miami */ }
    return 'miami';
}
// the cities whose map data this file carries (web/build.mjs writes window.__NH_CITIES before the game's
// code): a city that is not in the file cannot be played, and the page plays Miami
function carried(id) {
    if (id === 'miami') return true;
    if (typeof globalThis !== 'undefined' && globalThis.__NH_FORCE_CITY) return true;
    const list = (typeof window !== 'undefined' && window.__NH_CITIES) || (typeof self !== 'undefined' && self.__NH_CITIES);
    return Array.isArray(list) && list.includes(id);
}
export const cityCarried = carried;
const asked = pick();
export const CITY = CITY_IDS.includes(asked) && carried(asked) ? asked : 'miami';
// true in every city but Miami: the world is that city's own map (world/plan.js), nothing of the Miami land
export const CITYMAP = CITY !== 'miami';
// the end of every saved game's key (core/settings.js): Miami's saves keep the keys they always had
export const SAVE_SUFFIX = CITYMAP ? '.' + CITY : '';

// Go to another city: remember it and load the page again in it. (The caller saves the game first.)
export function chooseCity(id) {
    if (!CITY_IDS.includes(id) || typeof window === 'undefined') return false;
    try { window.localStorage.setItem(KEY, id); } catch (e) { /* the address carries it */ }
    try {
        const u = new URL(window.location.href);
        if (id === 'miami') u.searchParams.delete('city'); else u.searchParams.set('city', id);
        if (u.href === window.location.href) window.location.reload(); else window.location.replace(u.href);
    } catch (e) { window.location.reload(); }
    return true;
}
