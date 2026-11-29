// What each app is called on the home screen and how its icon looks. The names are plain
// lettering of the real apps they stand in for (as the shops and cars of data/brands.js);
// the icons are our own simple drawings: a white line picture on a coloured tile, in
// colours of our own choosing. No logo, trademark picture or copied artwork.
//
// The internal ids stay as they were (saves and tests use them): 'contacts' is lettered
// "Phone", 'map' "Maps", 'bank' "Cash App", 'radio' "Spotify" and so on.

import { logosOn } from '../../data/logos.js';
import { brandIcon } from './brandicons.js';

const svg = (d, fill) => `<svg viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

// glyphs (white on the tile)
const G = {
    phone: svg('<path d="M6.5 3.5h3l1.5 4-2 1.3a10 10 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>'),
    messages: svg('<path d="M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L5 19.5l1.2-3.6C4.6 14.7 3.5 13 3.5 11c0-3.9 3.8-7 8.5-7z"/>'),
    maps: svg('<path d="M3.5 6.5l5-2 7 2.5 5-2v13l-5 2-7-2.5-5 2z"/><path d="M8.5 4.5v13M15.5 7v13"/><circle cx="15.5" cy="10" r="1.6" fill="currentColor"/>'),
    car: svg('<path d="M4 16v-3.5l2-5h12l2 5V16"/><path d="M3.5 16h17v2.5h-17z"/><circle cx="7.5" cy="13.5" r="1"/><circle cx="16.5" cy="13.5" r="1"/>'),
    bag: svg('<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>'),
    snap: svg('<rect x="3.5" y="5.5" width="17" height="14" rx="2.5"/><path d="M3.5 15l5-4 4 3 3-2 5 4"/><circle cx="15.5" cy="9.5" r="1.4"/><path d="M8 3.5h8"/>'),
    camera: svg('<path d="M4 8.5h3.2l1.8-2.5h6l1.8 2.5H20v10.5H4z"/><circle cx="12" cy="13.5" r="3.4"/>'),
    photos: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 16.5l5-5 4 4 2.5-2.5 5.5 5"/><circle cx="16" cy="8.8" r="1.6"/>'),
    music: svg('<path d="M6 18V9M10 18V5M14 18v-7M18 18V8"/>'),
    wallet: svg('<rect x="3.5" y="6.5" width="17" height="12" rx="2.5"/><path d="M3.5 9.5h17"/><path d="M15 14h3"/>'),
    house: svg('<path d="M3.5 11L12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>'),
    delivery: svg('<path d="M2.5 15V9.5h10V15"/><path d="M12.5 11.5h4l3 3V15h-7"/><circle cx="6" cy="16.5" r="1.6"/><circle cx="16" cy="16.5" r="1.6"/><path d="M5 7l2-2 2 2"/>'),
    findmy: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>'),
    weather: svg('<circle cx="9" cy="9" r="3"/><path d="M9 3.5v1M3.5 9h1M5.2 5.2l.7.7M12.8 5.2l-.7.7"/><path d="M9.5 19.5h7.5a3.5 3.5 0 0 0 0-7 4.8 4.8 0 0 0-9.2 1.6A2.7 2.7 0 0 0 9.5 19.5z"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'),
    gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
    stats: svg('<path d="M5 20V11M10 20V5M15 20v-6M20 20V9"/>'),
    flag: svg('<path d="M5 21V4"/><path d="M5 5h12l-2.5 4L17 13H5"/>'),
    hanger: svg('<path d="M12 7.5a2 2 0 1 1 2-2"/><path d="M12 7.5v1.5L3.5 15.5h17L12 9"/>'),
    app: svg('<rect x="5" y="5" width="14" height="14" rx="3"/>'),
};

// [lettering, glyph, tile colour top, tile colour bottom]
export const APP_META = {
    contacts: ['Phone', 'phone', '#5fe08a', '#1e9e4c'],
    messages: ['Messages', 'messages', '#6ce07c', '#22a63a'],
    map: ['Maps', 'maps', '#7fc8ff', '#2f7fd8'],
    uber: ['Uber', 'car', '#3a3d44', '#101114'],
    ubereats: ['Uber Eats', 'bag', '#ffb15c', '#e2681c'],
    instagram: ['Instagram', 'snap', '#8f6bff', '#d1428d'],
    camera: ['Camera', 'camera', '#a9aeb7', '#5b6069'],
    photos: ['Photos', 'photos', '#7ee1ff', '#3a8ee6'],
    radio: ['Spotify', 'music', '#3b3550', '#14111f'],
    bank: ['Cash App', 'wallet', '#2b4c8c', '#0f2552'],
    zillow: ['Zillow', 'house', '#ff8a6b', '#d4403a'],
    carvana: ['Carvana', 'delivery', '#6c7cff', '#3243b8'],
    findmy: ['Find My', 'findmy', '#3ad0c2', '#137d86'],
    weather: ['Weather', 'weather', '#7ec3ff', '#3168d6'],
    clock: ['Clock', 'clock', '#3b3b40', '#0c0c0e'],
    settings: ['Settings', 'gear', '#b5b9c2', '#6c717c'],
    stats: ['Stats', 'stats', '#3d4a6e', '#1a223b'],
    jobs: ['Jobs', 'flag', '#ffd36b', '#e09a17'],
    wardrobe: ['Wardrobe', 'hanger', '#e7a8ff', '#9b4fd1'],
    property: ['Property', 'house', '#ff8a6b', '#d4403a'],
    business: ['Businesses', 'stats', '#00abeb', '#051a53'],     // (round 11: game/business/phone.js)
};

// An app's lettering on the home screen (internal id -> name; an app another piece adds keeps its own).
export function appName(app) { const m = APP_META[app.id]; return m ? m[0] : app.name || app.id; }

// The icon's markup: a tile with the glyph (or, for an app another piece adds with a text or
// SVG icon, that on a neutral tile).
export function appIcon(app, setIcon) {
    const m = APP_META[app.id], e = document.createElement('span');
    e.className = 'ph-ico ph-appico';
    // the brands' own colours and marks when the "Brand logos" setting is on (phone/brandicons.js)
    const b = logosOn() && brandIcon(app.id);
    if (b) { e.style.background = b[0]; e.innerHTML = b[1]; e.classList.add('ph-brand'); return e; }
    if (m) { e.style.background = `linear-gradient(160deg, ${m[2]}, ${m[3]})`; e.innerHTML = G[m[1]] || G.app; }
    else { e.style.background = 'linear-gradient(160deg, #8a90a0, #4a5060)'; setIcon(e, app.icon); }
    return e;
}
export const GLYPH = G;

// The home screen's order. The dock: four apps along the bottom (iPhone and Galaxy alike);
// the grid: the rest, in this order; apps other pieces add come after.
export const DOCK = ['contacts', 'messages', 'map', 'radio'];
export const ORDER = ['uber', 'ubereats', 'instagram', 'camera', 'photos', 'bank', 'zillow', 'carvana', 'findmy', 'weather', 'clock', 'settings', 'jobs', 'stats'];
// apps another app covers (the properties piece's own app: Zillow does what it did)
export const HIDDEN = { property: 'zillow' };
