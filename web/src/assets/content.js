// Reading the Content pack (round 31). The game's code for the new regions, the pack missions and the pack activities
// is all in the game; what they need from the pack is data, read here and nowhere else:
//
//   await contentFile(path)     the bytes (Uint8Array) of one file of the Content pack, or null
//   await contentJSON(path)     the same file read as JSON (a plain object), or null when it is missing or not JSON
//   contentRegions()            the region ids the Content pack was last seen to carry (kept in this browser, so the
//                               choice of city can be made before any code runs: core/city.js reads the same key)
//   rememberRegions(ids)        write that list (game/content/index.js, when it has read the pack's index)
//
// Where a file comes from, first that has it:
//   1. the installed Content pack: assets/packs.js packFile('content', path) (the shared container; see its file)
//   2. a page built with  node web/build.mjs --with-content  (tests and an all-in-one file): every file of the pack's
//      collector embedded as <script type="application/octet-stream" id="nh-content:<path>"> (base64)
// Nothing is ever fetched from the network, and nothing read here is run as code: JSON is parsed, map files are
// unpacked by the world as before.
import { packFile, hasPack } from './packs.js';

export const REGIONS_KEY = 'sbs.packs.regions';

function embedded(path) {
    if (typeof document === 'undefined') return null;
    const el = document.getElementById('nh-content:' + path);
    if (!el) return null;
    try {
        const bin = atob(el.textContent.trim()), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        return u8;
    } catch (e) { return null; }
}
// (node.js tests: the collector's own output, if a test has put it in globalThis.__NH_CONTENT as { path: Uint8Array })
function inNode(path) {
    const m = typeof globalThis !== 'undefined' && globalThis.__NH_CONTENT;
    return m && m[path] ? m[path] : null;
}

export async function contentFile(path) {
    if (typeof path !== 'string' || !/^[a-z0-9_./-]+$/.test(path) || path.includes('..')) return null;
    try {
        const b = await packFile('content', path);
        if (b) return b instanceof Uint8Array ? b : new Uint8Array(b);
    } catch (e) { /* the pack could not be read: the embedded copy, if any */ }
    return embedded(path) || inNode(path);
}

// A file the pack keeps gzipped (path ends in .gz) is unpacked here; JSON must be a plain object or array.
export async function contentJSON(path) {
    let u8 = await contentFile(path);
    if (!u8) return null;
    try {
        if (path.endsWith('.gz')) {
            if (typeof DecompressionStream === 'undefined') return null;
            const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
            u8 = new Uint8Array(await new Response(ds).arrayBuffer());
        }
        const v = JSON.parse(new TextDecoder().decode(u8));
        return v && typeof v === 'object' ? v : null;
    } catch (e) { console.warn('content pack: ' + path + ' could not be read'); return null; }
}

// is there any Content pack to read from? (the installed one, or an embedded copy in this page)
export function contentThere() {
    try { if (hasPack('content')) return true; } catch (e) { /* no */ }
    return typeof document !== 'undefined' && !!document.getElementById('nh-content:meta/index.json');
}

export function contentRegions() {
    try {
        const v = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(REGIONS_KEY)) || '[]');
        return Array.isArray(v) ? v.filter((s) => typeof s === 'string') : [];
    } catch (e) { return []; }
}
export function rememberRegions(ids) {
    try {
        if (typeof localStorage === 'undefined') return;
        if (ids && ids.length) localStorage.setItem(REGIONS_KEY, JSON.stringify(ids)); else localStorage.removeItem(REGIONS_KEY);
    } catch (e) { /* storage refused: the regions are offered once the pack is read again */ }
}
