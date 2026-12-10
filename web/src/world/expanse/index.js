// The world expanse (round 26): more land round a city, from map data that the HD texture pack carries.
//
// A city's world is its real map in the middle and the belt round it (data/cities/<id>.js `belt`): land the game lays
// out itself, district by district, with its own lattice streets, lots, buildings, trees and people. The expanse makes
// the belt deeper on a side and lays new districts in the added band: a town, suburbs, farms, woods, desert, a coast.
// Nothing here is a mesh or a picture: it is a short description per city (map/expanse.json in the pack, written by
// web/tools/expanse_data.mjs), and the shared rules of the belt build everything from it. So the game file stays the
// size it was; the new land comes with the pack and goes with it.
//
// Where it comes from. The world's size is fixed before any of the game's code runs further than this file (world/plan.js
// reads it while it is loaded), and the pack is only read later, while the textures are planned (assets/hdpack.js). So,
// as the Content pack's city list does (core/city.js PACK_CITIES), the checked description is kept in this browser's
// storage when the pack is read (rememberExpanse below), and the next start of the game lays the land out from it. Taking
// the pack out, or installing another, clears or replaces it at the next start; the Settings row says "(used from the next
// start of the game)" as it already does for the pack itself.
//
// Which side may grow: south only. The lattice of the belt's streets starts at the world's north-west corner and is
// numbered row by row, so growing north or west would move every street of the belt, and growing east would put new
// streets into every row; growing south adds rows after all of them. The new land's streets (and the few of the old
// belt's rim that the new land changes) are numbered after every street of the old belt (world/plan.js), so the places
// the game hands out by street number stay where they were (web/test/expanse.test.mjs checks it).
//
// Everything read is checked again here (kinds, names, numbers in range); anything else is dropped. Used by the HD
// edition only (core/edition.js HD); every other edition, and a city without a description, is exactly as before.
// window.__NH_EXPANSE (EXPANSE below) is the state for the tests and the Settings row.
//
// This file imports nothing but the city's id (it is loaded in node.js by the plan's tests too).

import { CITY } from '../../core/city.js';

export const EXPANSE_KEY = 'sbs.expanse.v1';
export const EXPANSE_FORMAT = 'sbs-expanse';
// what a part may be: the belt's own district kinds (world/plan.js KIND_LIKE, world/districts/*.js)
export const XP_KINDS = new Set(['suburb', 'village', 'town', 'blocks', 'farm', 'woods', 'forest', 'civic', 'industry', 'port', 'golf', 'villas', 'quarry', 'midtown', 'towers', 'old', 'marina']);
const RIMS = new Set(['hills', 'mountains', 'desert', 'forest', 'plain', 'sea']);
export const XP_SIDES = ['s'];                          // (the other sides would renumber the old belt's streets: see above)
const MAX_ADD = 4000, MIN_ADD = 600, MAX_PARTS = 10;
const NAME_RE = /^[A-Za-z0-9 .,'&()-]{1,48}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const text = (v, def) => (typeof v === 'string' && NAME_RE.test(v) ? v : def);

// One city's description, checked. Returns { sides: { e?, s? }, km2? } or null.
export function cleanCity(c) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
    const out = { sides: {} };
    for (const side of XP_SIDES) {
        const s = c[side];
        if (!s || typeof s !== 'object') continue;
        const add = num(s.add, MIN_ADD, MAX_ADD);
        if (add === null || !Array.isArray(s.parts) || !s.parts.length) continue;
        const parts = [];
        for (const p of s.parts.slice(0, MAX_PARTS)) {
            if (!p || typeof p !== 'object' || !XP_KINDS.has(p.kind) || !Array.isArray(p.at) || p.at.length !== 2) continue;
            const a = num(p.at[0], 0, 1), o = num(p.at[1], 0, 1);
            if (a === null || o === null) continue;
            const part = { name: text(p.name, null), kind: p.kind, at: [a, o], color: typeof p.color === 'string' && COLOR_RE.test(p.color) ? p.color : '#9aa880', landmark: text(p.landmark, 'the new land') };
            if (!part.name) continue;
            const dens = num(p.dens, 0.2, 1.5); if (dens !== null) part.dens = dens;
            const county = num(p.county, 0, 2); if (county !== null) part.county = Math.round(county);
            if (p.countyName !== undefined) { const cn = text(p.countyName, null); if (cn) part.countyName = cn; }
            parts.push(part);
        }
        if (!parts.length) continue;
        out.sides[side] = { add: Math.round(add / 64) * 64, parts, ...(RIMS.has(s.rim) ? { rim: s.rim } : {}) };
    }
    return Object.keys(out.sides).length ? out : null;
}
// The whole file's description, checked: { format, version, cities: { id: city } } -> { id: city } (only good ones).
export function cleanExpanse(j) {
    if (!j || typeof j !== 'object' || j.format !== EXPANSE_FORMAT || j.version !== 1 || !j.cities || typeof j.cities !== 'object') return null;
    const out = {};
    for (const [id, c] of Object.entries(j.cities)) { if (!/^[a-z]{2,20}$/.test(id)) continue; const k = cleanCity(c); if (k) out[id] = k; }
    return Object.keys(out).length ? out : null;
}

function edition() { return (typeof window !== 'undefined' && window.__NH_EDITION) || (typeof self !== 'undefined' && self.__NH_EDITION) || 'full'; }
// the description in use for this city, read once at start-up
function read() {
    // (node.js tests: set before the game's modules are imported)
    if (typeof globalThis !== 'undefined' && globalThis.__NH_FORCE_EXPANSE !== undefined) {
        const f = globalThis.__NH_FORCE_EXPANSE;
        return f && f[CITY] ? cleanCity(f[CITY]) : null;
    }
    if (edition() !== 'hd' || CITY === 'miami') return null;
    try {
        if (typeof window === 'undefined' || !window.localStorage) return null;
        const v = JSON.parse(window.localStorage.getItem(EXPANSE_KEY) || 'null');
        if (!v || typeof v !== 'object' || typeof v.pack !== 'string' || !v.cities) return null;
        const c = v.cities[CITY];
        const k = c ? cleanCity(c) : null;
        if (k) k.pack = v.pack;
        return k;
    } catch (e) { return null; }
}
export const XP = read();
export const EXPANSE = { on: !!XP, city: CITY, pack: XP ? XP.pack || '' : '', sides: XP ? Object.keys(XP.sides) : [], km2: 0, next: '', districts: [] };
if (typeof window !== 'undefined') window.__NH_EXPANSE = EXPANSE;
// Extra metres on a side ('n', 'e', 's', 'w'); 0 where the side does not grow.
export const xpAdd = (side) => (XP && XP.sides[side] ? XP.sides[side].add : 0);

// (assets/hdpack.js, once the pack is read) Keep the pack's checked description for the next start, or clear it when there is
// no pack. `json`: the parsed map/expanse.json, or null. Returns what changes at the next start ('' when nothing does).
export function rememberExpanse(packId, json) {
    let next = '';
    try {
        if (typeof window === 'undefined' || !window.localStorage) return '';
        const ls = window.localStorage, was = ls.getItem(EXPANSE_KEY);
        const cities = json ? cleanExpanse(json) : null;
        if (!cities) { if (was) { ls.removeItem(EXPANSE_KEY); next = 'the new land is taken out at the next start'; } }
        else {
            const v = JSON.stringify({ pack: packId, cities });
            if (v !== was) { ls.setItem(EXPANSE_KEY, v); next = cities[CITY] ? 'the new land is laid out from the next start' : ''; }
        }
    } catch (e) { /* storage refused: the map stays as it is */ }
    EXPANSE.next = next;
    return next;
}

// ---- for world/plan.js and world/miami/region.js
// The districts of the added bands. orig: { X0, Z0, X1, Z1 } the real map's rectangle, depth(side) the old belt's depth on
// a side, push(d): adds a district to the plan's list and returns its id. Returns the bands' parts, each { id, x, z }.
let BANDS = null;
export function xpDistricts(orig, depth, push, countyOf) {
    BANDS = { orig, depth: { e: depth('e'), s: depth('s'), w: depth('w'), n: depth('n') }, parts: {} };
    if (!XP) return BANDS;
    const { X0, Z0, X1, Z1 } = orig, D = BANDS.depth;
    const xa = X0 - D.w, xb = X1 + D.e + xpAdd('e'), za = Z0 - D.n, zb = Z1 + D.s + xpAdd('s');
    for (const side of XP_SIDES) {
        const sd = XP.sides[side]; if (!sd) continue;
        BANDS.parts[side] = sd.parts.map((p) => {
            const out = sd.add * p.at[1];
            const x = side === 's' ? xa + p.at[0] * (xb - xa) : X1 + D.e + out;
            const z = side === 's' ? Z1 + D.s + out : za + p.at[0] * (zb - za);
            const id = push({ name: p.name, seed: [Math.round(x), Math.round(z)], w: 1, color: p.color, landmark: p.landmark, county: p.county ?? countyOf(p), kind: p.kind, dens: p.dens, belt: true, side, xp: true, ...(p.countyName ? { countyName: p.countyName } : {}) });
            EXPANSE.districts.push({ id, name: p.name, kind: p.kind, side, seed: [Math.round(x), Math.round(z)] });
            return { id, x, z };
        });
    }
    return BANDS;
}
// Is (x, z) in an added band (beyond the old belt)? 's', 'e' or ''. `pad`: metres of the old belt counted with it.
export function xpBand(x, z, pad = 0) {
    if (!XP || !BANDS) return '';
    const { X1, Z1 } = BANDS.orig, D = BANDS.depth;
    if (XP.sides.s && z > Z1 + D.s - pad) return 's';
    if (XP.sides.e && x > X1 + D.e - pad) return 'e';
    return '';
}
// The district of a point of an added band (the nearest part's seed), or -1 outside them.
export function xpPartAt(x, z) {
    const b = xpBand(x, z);
    if (!b) return -1;
    const P = BANDS.parts[b];
    if (!P || !P.length) return -1;
    let best = P[0].id, bd = Infinity;
    for (const p of P) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < bd) { bd = q; best = p.id; } }
    return best;
}
// The rim of an added band's side when it has its own, else null.
export const xpRim = (side) => (XP && XP.sides[side] && XP.sides[side].rim) || null;
