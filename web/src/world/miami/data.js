// The Miami map data (web/models/miami/miami.bin.gz, made by web/tools/miami/convert.mjs
// from OpenStreetMap; map data (c) OpenStreetMap contributors, ODbL).
//
// In the browser the file is embedded in the page by web/build.mjs as a block of base64
// (<script type="application/octet-stream" id="nh-miami">) and unpacked once before the
// world is made (preloadMiami, called by main.js). In node.js (the tests) it is read from
// disk when first asked for. miamiBytes() returns the unpacked bytes, or null when there
// are none (the region is then left out and the map is as it was).

import { CITY, CITYMAP, PACK_REGION, chooseCity } from '../../core/city.js';
import { contentFile, contentRegions, rememberRegions } from '../../assets/content.js';
// (round 21) in another city the same two functions give that city's file: <script id="nh-city-<id>">
// in the page, web/models/cities/<id>.bin.gz on disk
const ELEMENT = CITYMAP ? 'nh-city-' + CITY : 'nh-miami';

let bytes = null, tried = false;

export async function preloadMiami() {
    if (bytes || typeof document === 'undefined') return;
    // (round 21: the other cities' data blocks are text this page will never read: out of the document, so they cost
    // no memory while another city is played; a flight loads the page again, with all of them)
    try { for (const o of document.querySelectorAll('script[id^="nh-city-"]')) if (o.id !== ELEMENT) o.remove(); if (ELEMENT !== 'nh-miami') { const m = document.getElementById('nh-miami'); if (m) m.remove(); } } catch (e) { /* they stay */ }
    const el = document.getElementById(ELEMENT);
    // (round 24: Light and Mini with the Content pack: the city's file comes from the checked pack, assets/lookpack.js)
    const packed = !el && CITYMAP && typeof window !== 'undefined' && window.__NH_PACK_CITY && window.__NH_PACK_CITY.id === CITY ? window.__NH_PACK_CITY.gz : null;
    // (round 31: a region of the Content pack: its map data is in the pack, never in the page; without it, back to Miami)
    let region = null;
    if (!el && !packed && PACK_REGION) {
        region = await contentFile(`city/${CITY}.bin.gz`);
        if (!region) {
            console.warn(`content pack: no map data for ${CITY}: back to Miami`);
            rememberRegions(contentRegions().filter((id) => id !== CITY));
            chooseCity('miami');
            await new Promise(() => { /* the page is loading again in Miami */ });
        }
    }
    if (!el && !packed && !region) { tried = true; return; }
    try {
        let u8 = packed || region;
        if (!u8) {
            const bin = atob(el.textContent.trim());
            u8 = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        }
        if (packed) window.__NH_PACK_CITY = null;
        const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
        bytes = new Uint8Array(await new Response(ds).arrayBuffer());
    } catch (e) { console.warn('Miami data could not be read:', e); }
    tried = true;
}

export function miamiBytes() {
    if (bytes || tried) return bytes;
    tried = true;
    try {
        const gp = typeof process !== 'undefined' && process.getBuiltinModule;
        if (gp) {
            const fs = gp('node:fs'), zlib = gp('node:zlib'), path = gp('node:path');
            // (from the repository or web/, or beside the script that runs: web/test/*.mjs, web/tools/...)
            const rel = PACK_REGION ? path.join('models', 'regions', CITY + '.bin.gz') : CITYMAP ? path.join('models', 'cities', CITY + '.bin.gz') : path.join('models', 'miami', 'miami.bin.gz');
            const tries = [path.join(process.cwd(), 'web', rel), path.join(process.cwd(), rel)];
            if (process.argv[1]) for (let d = path.dirname(path.resolve(process.argv[1])), k = 0; k < 4; k++, d = path.dirname(d)) tries.push(path.join(d, rel), path.join(d, 'web', rel));
            const file = tries.find((f) => fs.existsSync(f));
            if (file) bytes = new Uint8Array(zlib.gunzipSync(fs.readFileSync(file)));
        }
    } catch (e) { bytes = null; }
    return bytes;
}
