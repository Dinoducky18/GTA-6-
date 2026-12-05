// Fetch the OpenStreetMap data of a city's area into a local cache that is never committed
// (web/tools/city/cache/<id>/*.osm), for web/tools/city/convert.mjs.
//   node web/tools/city/fetch.mjs --city newyork [--source api|overpass] [--pause 2500] [--tile 0.01] [--api URL]
//   node web/tools/city/fetch.mjs --city newyork --dem      the real ground heights (see below)
//   node web/tools/city/fetch.mjs --city atlanta --box w,s,e,n --name airport
//                                                             (round 23) another box than the city's area, into
//                                                             cache/<id>/<name>/ (an airport, a river beyond the area)
// The area (a lat/lon box) comes from the city's own module (web/src/data/cities/<id>.js).
// It is asked for in tiles, one request at a time with a pause of at least two seconds between,
// and each tile is kept on disk so that nothing is fetched twice (delete the cache folder to
// fetch again). Two sources:
//   --source api       (default) the main OpenStreetMap API's map call in tiles of 0.01 degrees; a tile
//                      refused for size is split in four
//   --source overpass  an Overpass API server in a few big tiles (fewer requests, when a server has room) Only positions and tags are asked
// for: no mapper names, changesets or timestamps. The client names itself generically.
// Map data (c) OpenStreetMap contributors, Open Database Licence (ODbL).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const id = arg('city', '');
if (!id) { console.error('usage: node web/tools/city/fetch.mjs --city <id>'); process.exit(1); }
const city = (await import(`../../src/data/cities/${id}.js`)).default;
const BOX = arg('box', '') ? arg('box', '').split(',').map(Number) : null;
const A = BOX ? { w: BOX[0], s: BOX[1], e: BOX[2], n: BOX[3] } : city.area;
const SOURCE = arg('source', 'api');
const PAUSE = Math.max(2000, +arg('pause', 2500));
const STEP = +arg('tile', SOURCE === 'api' ? 0.01 : 0.035);
const APIS = arg('api', '') ? [arg('api', '')] : ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
export const cacheDir = (cid) => path.join(HERE, 'cache', cid);
const CACHE = BOX ? path.join(cacheDir(id), arg('name', 'box')) : cacheDir(id);
fs.mkdirSync(CACHE, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// everything the converter reads: tagged nodes and the ways of the box (with every node of those
// ways, also the ones just outside it), and the multipolygons (lakes, parks, big buildings)
const query = (s, w, n, e) => `[out:xml][timeout:300][maxsize:1073741824][bbox:${s},${w},${n},${e}];
(node[~"^(amenity|shop|tourism|leisure|office|place|highway|natural|aeroway|man_made|railway|public_transport|historic|craft)$"~"."];way;);
out body qt;
way; node(w); out skel qt;
relation[type=multipolygon]; out body qt;`;

async function tile(w, s, e, n) {
    const f = path.join(CACHE, `t_${w.toFixed(4)}_${s.toFixed(4)}.osm`);
    if (fs.existsSync(f)) return 0;
    const tmp = f + '.tmp';
    for (let tries = 0; tries < 6; tries++) {
        const api = APIS[tries % APIS.length];
        let code = '000';
        try {
            code = execFileSync('curl', ['-s', '-o', tmp, '-w', '%{http_code}', '-A', 'mapgen/0.1', '--max-time', '600', '--data-urlencode', 'data=' + query(s.toFixed(5), w.toFixed(5), n.toFixed(5), e.toFixed(5)), api]).toString().trim();
        } catch (x) { code = '000'; }
        await sleep(PAUSE);
        const ok = code === '200' && fs.statSync(tmp).size > 200 && fs.readFileSync(tmp).subarray(-200).toString().includes('</osm>');
        if (ok) { fs.renameSync(tmp, f); console.log('ok', path.basename(f), (fs.statSync(f).size / 1e6).toFixed(1) + ' MB'); return 1; }
        console.log('retry', code, api, path.basename(f));
        await sleep(PAUSE * (2 + tries * 2));
    }
    console.error('could not fetch', f); process.exit(2);
}

// the main API: a tile of the map; refused for size (400): split in four
async function apiTile(w, s, st, depth = 0) {
    const f = path.join(CACHE, `a_${w.toFixed(5)}_${s.toFixed(5)}_${st.toFixed(5)}.osm`);
    if (fs.existsSync(f) || fs.existsSync(f + '.split')) { if (!fs.existsSync(f + '.split')) return 0; }
    else {
        const tmp = f + '.tmp';
        const url = `https://api.openstreetmap.org/api/0.6/map?bbox=${w.toFixed(5)},${s.toFixed(5)},${(w + st).toFixed(5)},${(s + st).toFixed(5)}`;
        for (let tries = 0; ; tries++) {
            let code = '000';
            try { code = execFileSync('curl', ['-s', '-o', tmp, '-w', '%{http_code}', '-A', 'mapgen/0.1', '--max-time', '240', url]).toString().trim(); } catch (x) { code = '000'; }
            await sleep(PAUSE);
            if (code === '200' && fs.readFileSync(tmp).subarray(-200).toString().includes('</osm>')) { fs.renameSync(tmp, f); console.log('ok', path.basename(f), (fs.statSync(f).size / 1e6).toFixed(1) + ' MB'); return 1; }
            if (code === '400' && depth < 3) { fs.writeFileSync(f + '.split', ''); break; }
            if (tries >= 5) { console.error('could not fetch', url, code); process.exit(2); }
            console.log('retry', code, path.basename(f));
            await sleep(PAUSE * (2 + tries * 3));
        }
    }
    const h = st / 2; let k = 0;
    for (const [dx, dy] of [[0, 0], [h, 0], [0, h], [h, h]]) k += await apiTile(w + dx, s + dy, h, depth + 1);
    return k;
}

// --dem: the real ground heights, from the public AWS Terrain Tiles ("terrarium" PNG tiles at zoom 12, about
// 30 m a pixel; https://registry.opendata.aws/terrain-tiles/: Mapzen terrain tiles, built from open elevation
// data (SRTM, USGS 3DEP/NED and others; see its attribution page), free to use with attribution). A handful
// of tiles a city, kept in the cache (cache/<id>/dem/<z>_<x>_<y>.png); the converter writes them into the
// map file as the height raster when they are there.
if (process.argv.includes('--dem')) {
    const Z = 12, dir = path.join(CACHE, 'dem');
    fs.mkdirSync(dir, { recursive: true });
    const tx = (lon) => Math.floor((lon + 180) / 360 * 2 ** Z), ty = (lat) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** Z); };
    let k = 0;
    for (let y = ty(A.n); y <= ty(A.s); y++) for (let x = tx(A.w); x <= tx(A.e); x++) {
        const f = path.join(dir, `${Z}_${x}_${y}.png`);
        if (fs.existsSync(f)) continue;
        const code = execFileSync('curl', ['-s', '-o', f + '.tmp', '-w', '%{http_code}', '-A', 'mapgen/0.1', '--max-time', '120', `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`]).toString().trim();
        await sleep(PAUSE);
        if (code !== '200') { console.error('could not fetch height tile', Z, x, y, code); process.exit(2); }
        fs.renameSync(f + '.tmp', f); k++;
    }
    console.log(`done: ${k} height tile(s) fetched into ${dir}`);
    process.exit(0);
}

let n = 0;
// (a margin of about 300 m round the area: roads and coast are followed a little past its edge)
const M = 0.003, w0 = A.w - M, e0 = A.e + M, s0 = A.s - M, n0 = A.n + M;
const nx = Math.ceil((e0 - w0) / STEP), ny = Math.ceil((n0 - s0) / STEP);
if (SOURCE === 'api') {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) n += await apiTile(w0 + i * STEP, s0 + j * STEP, STEP);
} else for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const w = w0 + (e0 - w0) * i / nx, s = s0 + (n0 - s0) * j / ny;
    n += await tile(w, s, w + (e0 - w0) / nx, s + (n0 - s0) / ny);
}
console.log(`done: ${n} tile(s) fetched into ${CACHE}`);
