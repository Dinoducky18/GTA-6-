// SBS - Sandbox Simulator: build script.
//
//   node web/build.mjs            writes web/dist/SBS-SandboxSimulator.html (the full game with
//                                 the CC0 textures and models of web/assets/ inside, about 100 MB)
//   node web/build.mjs --lite     writes web/dist/SBS-SandboxSimulator-lite.html (no assets, about
//                                 2.5 MB: the game then paints its own textures, as it always could)
// Each file is also written as a copy under its old name (NeonHarbor.html, NeonHarbor-lite.html ...).
//   node web/build.mjs --look-pack [path]  (round 24) writes web/dist/SBS-Look-Pack.sbslook, the optional Look pack for Light
//                                 and Mini (at most 22,000,000 bytes; web/tools/lookpack.mjs, src/assets/lookpack.js)
//   node web/build.mjs --content-pack [path]  (round 24) writes web/dist/SBS-Content-Pack.sbscontent: the other five cities and
//                                 the people for Light and Mini (at most 22,000,000 bytes; web/tools/lookpack.mjs)
//   node web/build.mjs --pack [path]  (round 26) writes web/dist/SBS-Pack.sbspack: the Look and Content packs in ONE file for
//                                 Light and Mini (at most 22,000,000 bytes; --no-people leaves the people out)
//   node web/build.mjs --light    (round 12) writes web/dist/SBS-SandboxSimulator-Light.html: the Light
//                                 edition for weaker computers (the small textures and models, no people
//                                 pack; the automatic settings suggest it on a weak machine)
//   node web/build.mjs --mini     writes web/dist/SBS-SandboxSimulator-Mini.html: the Mini edition for
//                                 Chromebooks and 4 GB laptops (src/core/edition.js: the island alone,
//                                 half the things to do, 30 % of the missions, very low settings; no
//                                 textures, no people pack, no Miami map data, no car shading files)
//   node web/build.mjs --hd       (desktop app only) writes web/dist/SBS-SandboxSimulator-HD.html and web/dist/hd/assets/:
//                                 the HD edition. The full build's code and assets, but the assets are NOT in the page:
//                                 they are files beside it (assets/core/), read when needed, and the HD pack
//                                 (web/assets/hd/, from web/tools/fetch_hd_assets.mjs) is listed in the page and
//                                 streamed while the game runs (src/assets/hdstream.js). Served by the desktop app
//                                 from app://hd/ (desktop/main.js); a page opened from a file cannot read them.
//   node web/build.mjs --hd --hd-ai --hd-real N --hd-pack-file [path] [--hd-pack-voices]
//                                 (round 22) also writes the optional HD texture pack: ONE file with the 2048 px
//                                 texture sets that --hd-ai / --hd-real leave OUT of the build (default path
//                                 web/dist/SBS-HD-Texture-Pack.sbshdpack; format and checks: desktop/hdpack.js,
//                                 web/tools/hdpack.mjs). The build itself is the same with or without the flag.
//                                 (round 26) the rebuilt pack, format version 2: those sets as WebP pictures from
//                                 web/assets/hd/pack/ (node web/tools/hdpack_encode.mjs), every set with its normal map
//                                 and occlusion + roughness, plus the world expanse's map data (the new land round each
//                                 city, web/tools/expanse.config.mjs); at most 395,000,000 bytes (--hd-pack-max N),
//                                 --hd-pack-legacy for the round 22-25 pack, --no-expanse without the map data.
//                                 (round 31) --hd-pack-cars also puts the car bodies in it (they ship in the Full Content pack)
//   node web/build.mjs --packs --edition full|light|mini [--kind content,hd,opt,mp] [--out <folder>]
//                                 (round 31) writes the optional packs of one edition (web/dist/packs/<edition>/
//                                 SBS-<Kind>-Pack-<Edition>.sbspk): each kind's collector web/tools/packs/<kind>.mjs,
//                                 fitted under the cap of src/assets/pack_format.js PACK_CAPS (Full 395,000,000 bytes,
//                                 Light 23,000,000, Mini 8,000,000 each). Format and checks: src/assets/pack_format.js.
//   node web/build.mjs ... --signal-url https://<address>   (round 30) the multiplayer room server's address
//                                 (server/cloudflare/README.md); without it the game never contacts a server
//   node web/build.mjs --size full | standard | small | large
//                                 the same game with other sets of assets (profiles in
//                                 web/tools/assets.config.mjs; full is the default since round 10:
//                                 every asset, the texture sets' colour as KTX2; standard is the
//                                 earlier, smaller build, all WebP). The others are written as
//                                 SBS-SandboxSimulator-<size>.html and are converted from the
//                                 downloaded originals on first use.
//
// The assets come from `node web/tools/fetch_assets.mjs` (web/assets/<size>/index.json
// lists them). Without them the full build is the same as the lite one, under the usual name,
// so that the tests can run either way. Each asset goes into the page as its own
// <script type="application/octet-stream"> block of base64 that the browser never runs
// and the game decodes to a Blob only when it needs it.
//
// The game is written as plain ES modules in web/src/. A page opened from file://
// cannot load modules from other files, so this script joins them into ONE classic
// <script> inside ONE html file: three.js first, then every module of the game in the
// order its imports need. No npm packages are required.
//
// The bundler is deliberately small. It understands the import and export forms the
// game's own code uses:
//   import { a, b as c } from './x.js';     import * as NS from './x.js';
//   import THREE_DEFAULT from 'three';       (not used)
//   export function f() {}   export class C {}   export const x = ...;   export let y = ...;
//   export { a, b as c };
// Exported bindings are copied when a module finishes loading, so a module must not
// reassign an exported let and expect the importer to see it (the game never does).

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { nvCopyVoices } from './tools/voices/worker_source.mjs';
import { writeHdPack, writePlaceholder, HDPACK_DEFAULT } from './tools/hdpack.mjs';
import { writeLookPack, LOOK_DEFAULT, writeContentPack, CONTENT_DEFAULT, writeOnePack, PACK_DEFAULT } from './tools/lookpack.mjs';
import { LOOK } from './src/assets/lookpack_format.js';      // (integration: the pack size limit is LOOK.CAP, one constant for the tool and the game)

const WEB = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(WEB, 'src');
const DIST = path.join(WEB, 'dist');
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

async function threeSource() {
    const candidates = [
        path.join(WEB, 'node_modules', 'three', 'build', 'three.module.min.js'),
        path.join(WEB, 'vendor', 'three.module.min.js'),
    ];
    for (const c of candidates) {
        if (fs.existsSync(c)) {
            const text = fs.readFileSync(c, 'utf8');
            if (!text.startsWith('/**') || !text.includes('const t="170"')) {
                console.warn(`warning: ${c} does not look like three.js r170`);
            }
            return { text, from: path.relative(WEB, c) };
        }
    }
    console.log(`three.js not found locally, downloading ${THREE_URL}`);
    const res = await fetch(THREE_URL);
    if (!res.ok) throw new Error(`download failed: ${res.status}`);
    const text = await res.text();
    fs.mkdirSync(path.join(WEB, 'vendor'), { recursive: true });
    fs.writeFileSync(candidates[1], text);
    return { text, from: THREE_URL };
}

// three.module.min.js is a single module whose last statement is export{a as B,...}.
function wrapThree(text) {
    const at = text.lastIndexOf('export{');
    if (at < 0) throw new Error('three.js: export statement not found');
    const end = text.indexOf('}', at);
    const list = text.slice(at + 7, end).split(',').map((s) => s.trim()).filter(Boolean);
    const props = list.map((item) => {
        const m = item.match(/^([\w$]+)\s+as\s+([\w$]+)$/);
        return m ? `${m[2]}:${m[1]}` : `${item}:${item}`;
    });
    if (/\bimport\s*[{*\w]/.test(text.slice(0, 2000))) throw new Error('three.js: unexpected import');
    return `(function(){\n${text.slice(0, at)}\nreturn {${props.join(',')}};\n})()`;
}

const IMPORT_RE = /^[ \t]*import\s+(?:(\*\s+as\s+[\w$]+)|\{([^}]*)\}|([\w$]+))\s+from\s+['"]([^'"]+)['"]\s*;?/gm;
const SIDE_IMPORT_RE = /^[ \t]*import\s+['"]([^'"]+)['"]\s*;?/gm;

function resolveSpec(fromFile, spec) {
    if (spec === 'three') return 'three';
    if (spec.startsWith('three/addons/')) {
        const rel = spec.slice('three/addons/'.length);
        const p = path.join(WEB, 'vendor', 'addons', rel);
        if (!fs.existsSync(p)) throw new Error(`addon ${spec} missing (expected ${p})`);
        return p;
    }
    if (spec.startsWith('.')) return path.resolve(path.dirname(fromFile), spec);
    throw new Error(`${fromFile}: cannot resolve import '${spec}'`);
}

function transformModule(file, code, idOf) {
    const deps = [];
    let out = code.replace(IMPORT_RE, (all, star, named, def, spec) => {
        const target = resolveSpec(file, spec);
        deps.push(target);
        const ref = `__m[${JSON.stringify(idOf(target))}]`;
        if (star) return `const ${star.replace(/\*\s+as\s+/, '').trim()} = ${ref};`;
        if (def) return `const ${def} = ${ref}.default;`;
        const parts = named.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
            const m = s.match(/^([\w$]+)\s+as\s+([\w$]+)$/);
            return m ? `${m[1]}: ${m[2]}` : s;
        });
        return `const { ${parts.join(', ')} } = ${ref};`;
    });
    out = out.replace(SIDE_IMPORT_RE, (all, spec) => {
        const target = resolveSpec(file, spec);
        deps.push(target);
        return `__m[${JSON.stringify(idOf(target))}];`;
    });
    const exported = [];
    out = out.replace(/^export\s+(async\s+function\*?|function\*?|class)\s+([\w$]+)/gm, (all, kw, name) => {
        exported.push([name, name]);
        return `${kw} ${name}`;
    });
    out = out.replace(/^export\s+(const|let|var)\s+([\w$]+)/gm, (all, kw, name) => {
        exported.push([name, name]);
        return `${kw} ${name}`;
    });
    out = out.replace(/^export\s+default\s+/gm, () => {
        exported.push(['default', '__default']);
        return 'const __default = ';
    });
    out = out.replace(/^export\s*\{([^}]*)\}\s*;?/gm, (all, list) => {
        for (const s of list.split(',').map((x) => x.trim()).filter(Boolean)) {
            const m = s.match(/^([\w$]+)\s+as\s+([\w$]+)$/);
            exported.push(m ? [m[2], m[1]] : [s, s]);
        }
        return '';
    });
    if (/^\s*export\s/m.test(out)) {
        const line = out.split('\n').find((l) => /^\s*export\s/.test(l));
        throw new Error(`${file}: unsupported export form: ${line.trim()}`);
    }
    if (/\bimport\s*\(/.test(out)) throw new Error(`${file}: dynamic import() is not supported`);
    const ret = exported.map(([k, v]) => (k === v ? k : `${k}: ${v}`)).join(', ');
    return { deps, body: `${out}\nreturn { ${ret} };` };
}

// (round 23) --light and --mini: the game's code without its whole-line comments and its indentation, so that the
// Light edition fits an e-mail (under 25 MB). Only lines that are nothing but a // comment go (a comment at the end of
// a line of code stays), and a line's leading spaces; nothing else changes. The Full and HD editions keep the code as it is.
const SLIM = process.argv.includes('--light') || process.argv.includes('--mini');
function slim(text) {
    if (!SLIM) return text;
    const out = [];
    for (const line of text.split('\n')) { const t = line.trimStart(); if (t.startsWith('//')) continue; out.push(t); }
    return out.join('\n');
}
function bundle(entry, threeWrapped) {
    const ids = new Map();
    const idOf = (abs) => {
        if (abs === 'three') return 'three';
        if (!ids.has(abs)) ids.set(abs, path.relative(SRC, abs).split(path.sep).join('/'));
        return ids.get(abs);
    };
    const done = new Set();
    const visiting = new Set();
    const order = [];
    const bodies = new Map();
    const depsOf = {};
    const visit = (abs) => {
        if (abs === 'three' || done.has(abs)) return;
        if (visiting.has(abs)) throw new Error(`import cycle through ${idOf(abs)}`);
        visiting.add(abs);
        if (!fs.existsSync(abs)) throw new Error(`missing module ${abs}`);
        const { deps, body } = transformModule(abs, slim(fs.readFileSync(abs, 'utf8')), idOf);
        bodies.set(abs, body);
        depsOf[idOf(abs)] = deps.map((d) => idOf(d));
        for (const d of deps) visit(d);
        visiting.delete(abs);
        done.add(abs);
        order.push(abs);
    };
    visit(entry);
    // Every module is kept as a function (__f) as well as run: a worker can then be made from the text of
    // the few modules it needs (src/vehicles/carprebuild.js does, to grow car bodies off the main thread).
    let js = '"use strict";\nconst __m = Object.create(null), __f = Object.create(null);\n';
    js += `__f["three"] = function(){ return ${threeWrapped}; };\n__m["three"] = __f["three"]();\n`;
    js += `window.__NH_MODS = { f: __f, order: ${JSON.stringify(order.map((abs) => idOf(abs)))}, deps: ${JSON.stringify(depsOf)} };\n`;
    for (const abs of order) {
        const id = JSON.stringify(idOf(abs));
        js += `\n// ---- ${idOf(abs)} ----\n__f[${id}] = function(){ "use strict";\n${bodies.get(abs)}\n};\n__m[${id}] = __f[${id}]();\n`;
    }
    return { js, modules: order.length };
}

// Car models from files: every web/assets/cars/<id>.glb is embedded (base64) and takes
// the place of the generated body of that id (src/vehicles/carglb.js).
// (round 29) Gzipped first ("gz:" before the base64; the game unpacks them with the browser's own
// DecompressionStream). The Light edition takes the lighter copies in web/assets/cars/light/ (a third
// of the triangles, so that the file stays under 25 MB); the Mini edition none (its generated bodies,
// tuned for 720p at 30 fps). --no-car-models leaves them out of any edition.
function carModels() {
    const base = path.join(WEB, 'assets', 'cars');
    if (process.argv.includes('--mini') || process.argv.includes('--no-car-models')) return { js: '', count: 0, bytes: 0 };
    const dir = process.argv.includes('--light') ? path.join(base, 'light') : base;
    if (!fs.existsSync(dir)) return { js: '', count: 0, bytes: 0 };
    // (round 29) only the cars listed in web/assets/cars/embed.json go in the page (the rest, made in batches by
    // web/tools/sketchfab_pipeline.mjs, ship in the HD pack: cars/<id>.glb); no list: every file
    const listFile = path.join(base, 'embed.json');
    const embed = fs.existsSync(listFile) ? new Set(JSON.parse(fs.readFileSync(listFile, 'utf8'))) : null;
    const out = {};
    let bytes = 0;
    for (const f of fs.readdirSync(dir).sort()) {
        if (!f.toLowerCase().endsWith('.glb')) continue;
        if (embed && !embed.has(f.slice(0, -4).replace(/\.rev$/, ''))) continue;
        const gz = zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 });
        out[f.slice(0, -4)] = 'gz:' + gz.toString('base64');
        bytes += gz.length;
    }
    const count = Object.keys(out).length;
    return { js: count ? `window.__NH_CAR_GLB=${JSON.stringify(out)};\n` : '', count, bytes };
}

// The vehicles' own models (round 5, web/models/cars/): the ambient occlusion baked in
// Blender for every generated car body (ao/<id>.ao -> window.__NH_CAR_AO, read by
// src/vehicles/carao.js) and the modelled aircraft, boats and the police helicopter
// (<name>.glb -> window.__NH_VEH_GLB, read by src/vehicles/vehglb.js). Tracked in git, so
// the lite build has them too. --no-vehicle-models leaves them out.
function vehicleModels() {
    const dir = path.join(WEB, 'models', 'cars');
    if (process.argv.includes('--no-vehicle-models') || !fs.existsSync(dir)) return { js: '', bytes: 0, ao: 0, glb: 0 };
    // (--mini: the modelled aircraft, boats and helicopter only, not the baked shading of the car bodies)
    const noAo = process.argv.includes('--mini') || process.argv.includes('--light');      // (round 23: Light too, so that it fits an e-mail)
    const ao = {}, glb = {};
    let bytes = 0;
    const aoDir = path.join(dir, 'ao');
    if (fs.existsSync(aoDir) && !noAo) for (const f of fs.readdirSync(aoDir).sort()) if (f.endsWith('.ao')) { const b = fs.readFileSync(path.join(aoDir, f)); bytes += b.length; ao[f.slice(0, -3)] = b.toString('base64'); }
    for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.glb')) { const b = fs.readFileSync(path.join(dir, f)); bytes += b.length; glb[f.slice(0, -4)] = b.toString('base64'); }
    const na = Object.keys(ao).length, ng = Object.keys(glb).length;
    let js = '';
    if (na) js += `window.__NH_CAR_AO=${JSON.stringify(ao)};\n`;
    if (ng) js += `window.__NH_VEH_GLB=${JSON.stringify(glb)};\n`;
    return { js, bytes, ao: na, glb: ng };
}
// Street furniture and trees made in Blender (web/tools/blender/world/): every
// web/models/world/<name>.glb is embedded (base64) in both builds, read by
// src/world/worldmodels.js. A few hundred KB in all.
function worldModels() {
    const dir = path.join(WEB, 'models', 'world');
    if (!fs.existsSync(dir)) return { js: '', count: 0, bytes: 0 };
    const out = {};
    let bytes = 0;
    for (const f of fs.readdirSync(dir).sort()) if (f.toLowerCase().endsWith('.glb')) { const b = fs.readFileSync(path.join(dir, f)); bytes += b.length; out[f.slice(0, -4)] = b.toString('base64'); }
    const count = Object.keys(out).length;
    return { js: count ? `window.__NH_WORLD_GLB=${JSON.stringify(out)};\n` : '', count, bytes };
}

// ---- asset embedding (round 10: the default profile is "full"; see web/tools/assets.config.mjs) ----
const DEFAULT_SIZE = 'full';
// The embedded assets: an index (JSON) and one inert block per file. Small scripts in
// between move the loading bar while the browser is still reading the file.
// (HD: the files are linked or copied to web/dist/hd/assets/core/ and the index gives their addresses)
function linkOrCopy(from, to) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    try { fs.rmSync(to, { force: true }); fs.linkSync(from, to); } catch (e) { fs.copyFileSync(from, to); }
}
const sha10 = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
function assetBlocks(lite, size, hd = false) {
    const indexFile = path.join(WEB, 'assets', size, 'index.json');
    if (lite) return { html: '', count: 0, bytes: 0 };
    if (!fs.existsSync(indexFile) && size !== DEFAULT_SIZE && fs.existsSync(path.join(WEB, 'assets', 'src'))) {
        // another size from the same downloads
        console.log(`converting the assets for --size ${size} ...`);
        const r = spawnSync(process.execPath, [path.join(WEB, 'tools', 'fetch_assets.mjs'), '--profile', size], { stdio: ['ignore', 'ignore', 'inherit'] });
        if (r.status !== 0) throw new Error(`web/tools/fetch_assets.mjs --profile ${size} failed`);
    }
    if (!fs.existsSync(indexFile)) {
        console.warn(`warning: web/assets/${size}/index.json not found (run node web/tools/fetch_assets.mjs${size === DEFAULT_SIZE ? '' : ` --profile ${size}`}): building without assets`);
        return { html: '', count: 0, bytes: 0 };
    }
    const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
    const parts = [];
    let bytes = 0, since = 0;
    const total = index.files.reduce((s, f) => s + f.bytes, 0);
    const files = [];
    index.files.forEach((f, i) => {
        const p = path.join(WEB, f.file);
        if (!fs.existsSync(p)) throw new Error(`asset ${f.file} is listed but missing (run node web/tools/fetch_assets.mjs)`);
        if (hd) {
            const b = fs.statSync(p).size;
            linkOrCopy(p, path.join(DIST, 'hd', 'assets', 'core', f.name));
            // (h: the start of the file's SHA-256, the AI texture cache's key of its source: src/assets/aiupscale)
            files.push({ name: f.name, url: `assets/core/${encodeURIComponent(f.name)}`, bytes: b, h: sha10(fs.readFileSync(p)) });
            bytes += b;
            return;
        }
        const buf = fs.readFileSync(p);
        files.push({ name: f.name, id: `nha${i}`, bytes: buf.length, h: sha10(buf) });
        parts.push(`<script type="application/octet-stream" id="nha${i}">${buf.toString('base64')}</script>`);
        bytes += buf.length; since += buf.length;
        if (since > 3 << 20) { since = 0; parts.push(`<script>window.__NH_read&&__NH_read(${(bytes / total).toFixed(3)})</script>`); }
    });
    const { files: _f, ...rest } = index;
    const json = JSON.stringify({ ...rest, files, totalBytes: bytes }).replace(/</g, '\\u003c');
    const html = `<script type="application/json" id="nh-assets">${json}</script>\n${parts.join('\n')}\n`;
    return { html, count: files.length, bytes };
}
// The HD pack (web/assets/hd/index.json): linked or copied to web/dist/hd/assets/hd/, listed in the page.
// Occlusion + roughness maps under 1024 px are left out (the game's HD slots for them are 1024 px).
// Which texture sets of the HD pack go into the build as real 2048 px files:
//   --hd                      all of them (about 620 MB)
//   --hd --hd-ai              none: the AI enhancer makes them on the player's computer (round 20)
//   --hd --hd-ai --hd-real N  the most-seen ones up to N MB (by class: hero, hero2, std, minor, x; then by their place
//                             in the list; a set that does not fit is passed over for a smaller one), the rest by the AI
// Returns the set of ids, or null for all.
let hdRealCache;
function hdRealIds(index) {
    if (hdRealCache !== undefined) return hdRealCache;
    if (!process.argv.includes('--hd-ai')) return (hdRealCache = null);
    const at = process.argv.indexOf('--hd-real'), budget = at > 0 ? Number(process.argv[at + 1]) * 1e6 : 0;
    const ids = new Set();
    if (budget > 0) {
        const rank = { hero: 0, hero2: 1, std: 2, minor: 3, x: 4 };
        const sizeOf = (t) => [['col', t.col], ['nor', t.nor], ['ar', t.ar >= 1024 ? t.ar : 0]].reduce((n, [k, res]) => {
            const f = path.join(WEB, 'assets', 'hd', 'tex', `${t.id}_${k}.ktx2`);
            return n < 0 || !res ? n : fs.existsSync(f) ? n + fs.statSync(f).size : -1;
        }, 0);
        let used = 0;
        const order = index.textures.map((t, i) => ({ t, i, r: rank[t.cls] ?? 5, b: sizeOf(t) })).filter((o) => o.b > 0).sort((a, b) => a.r - b.r || a.i - b.i);
        for (const o of order) if (used + o.b <= budget) { ids.add(o.t.id); used += o.b; }
        console.log(`HD: ${ids.size} of ${index.textures.length} texture sets as real 2048 px files (${(used / 1e6).toFixed(1)} MB of the ${(budget / 1e6).toFixed(0)} MB asked for), the others by the AI enhancer`);
    }
    return (hdRealCache = ids);
}
// (round 22) --hd-pack-file [path]: the sets left out of the build (not in `real`), as one pack file.
// (round 26) The rebuilt pack (format version 2): every set the build leaves out, from web/assets/hd/pack/ (WebP pictures made
// by web/tools/hdpack_encode.mjs: colour, normal map and occlusion + roughness for every set), and the world expanse's map
// data (map/expanse.json from web/tools/expanse.config.mjs: the land each city gains with the pack, web/src/world/expanse/).
// It must stay within 395,000,000 bytes (--hd-pack-max N to change it): over that, no pack is written. --hd-pack-legacy
// writes the round 22-25 pack instead (the sets' UASTC files, version 1: what the measurements compare against), and
// --hd-pack-max applies to it too only when given.
export const HDPACK_MAX = 395000000;
async function hdPackFile(index, real) {
    const at = process.argv.indexOf('--hd-pack-file');
    if (at < 0) return;
    const next = process.argv[at + 1];
    const out = path.resolve(next && !next.startsWith('--') ? next : path.join(DIST, HDPACK_DEFAULT));
    const legacy = process.argv.includes('--hd-pack-legacy');
    const mx = process.argv.indexOf('--hd-pack-max'), max = mx > 0 ? Number(process.argv[mx + 1]) : legacy ? Infinity : HDPACK_MAX;
    const srcIx = path.join(WEB, 'assets', 'hd', 'pack', 'index.json');
    const webp = !legacy && fs.existsSync(srcIx) ? JSON.parse(fs.readFileSync(srcIx, 'utf8')) : null;
    if (!legacy && !webp) { console.warn('warning: --hd-pack-file: web/assets/hd/pack/ is not here (run node web/tools/hdpack_encode.mjs): no pack written (--hd-pack-legacy writes the old one)'); return; }
    const fileOf = webp ? (id, k) => path.join(WEB, 'assets', 'hd', 'pack', 'tex', `${id}_${k}.webp`) : (id, k) => path.join(WEB, 'assets', 'hd', 'tex', `${id}_${k}.ktx2`);
    if (!index) { console.warn('warning: --hd-pack-file: the 2048 px texture files are not here (run node web/tools/fetch_hd_assets.mjs): no pack written'); return; }
    if (!real) { console.warn('warning: --hd-pack-file: this build holds every texture set itself (no --hd-ai), so nothing is left for a pack: no pack written'); return; }
    const sets = [];
    let skipped = 0;
    const byId = webp ? new Map(webp.sets.map((s2) => [s2.id, s2])) : null;
    for (const t of index.textures) {
        if (real.has(t.id)) continue;
        const w = byId && byId.get(t.id);
        const e = webp ? (w ? { id: t.id, use: t.use, cls: t.cls, col: w.col, nor: w.nor, ar: w.ar, enc: 'webp' } : null) : { id: t.id, use: t.use, cls: t.cls, col: t.col, nor: t.nor, ar: t.ar >= 1024 ? t.ar : 0 };
        if (e && ['col', 'nor', 'ar'].every((k) => !e[k] || fs.existsSync(fileOf(t.id, k))) && e.col) sets.push(e); else skipped++;
    }
    if (skipped) console.warn(`warning: --hd-pack-file: ${skipped} texture set(s) have no complete files here and are left out of the pack`);
    // (round 23) --hd-pack-voices: the neural voices' data files go into the pack too (web/assets/voices/), so that the
    // desktop build may leave them out of the .exe (desktop/build-app.mjs --voices-in-pack)
    const vdir = process.argv.includes('--hd-pack-voices') ? path.join(WEB, 'assets', 'voices') : null;
    if (vdir && !fs.existsSync(path.join(vdir, 'nv.json'))) console.warn('warning: --hd-pack-voices: web/assets/voices/ is not here (run node web/tools/voices/fetch_voices.mjs): the pack has no voices');
    if (!sets.length && !vdir) { console.warn('warning: --hd-pack-file: no texture set to pack: no pack written'); return; }
    // (round 26) the world expanse's map data
    const maps = [];
    if (!legacy && !process.argv.includes('--no-expanse')) {
        const { EXPANSE } = await import(pathToFileURL(path.join(WEB, 'tools', 'expanse.config.mjs')).href);
        const f = path.join(DIST, '.expanse.json');
        fs.mkdirSync(DIST, { recursive: true });
        fs.writeFileSync(f, JSON.stringify(EXPANSE));
        maps.push({ name: 'expanse', from: f });
    }
    // (round 29) the car bodies from CC BY models that are not embedded in the page (web/assets/cars/embed.json):
    // cars/<id>.glb, read by the game once the pack is accepted (assets/hdpack.js)
    // (round 31 integration) they now ship in the Full edition's Content pack (web/tools/packs/content.mjs, cars/<id>.glb,
    // read by src/assets/carpack.js), so they are left out here unless --hd-pack-cars asks for them: with the 86 cars of
    // round 29 halves 1 and 2 (117 MB) this older pack would pass its 395,000,000-byte limit and not be written at all
    const cars = [];
    if (!process.argv.includes('--no-car-models') && process.argv.includes('--hd-pack-cars')) {
        const cdir = path.join(WEB, 'assets', 'cars'), listFile = path.join(cdir, 'embed.json');
        const embed = fs.existsSync(listFile) ? new Set(JSON.parse(fs.readFileSync(listFile, 'utf8'))) : new Set();
        if (fs.existsSync(cdir)) for (const f of fs.readdirSync(cdir).sort()) if (/^[a-z0-9_]{1,40}\.glb$/.test(f) && !embed.has(f.slice(0, -4))) cars.push({ id: f.slice(0, -4), from: path.join(cdir, f) });
    }
    if (!sets.length && !vdir && !cars.length) { console.warn('warning: --hd-pack-file: nothing to pack: no pack written'); return; }
    const tmp = `${out}.check`;
    const r = writeHdPack(tmp, sets, fileOf, vdir && fs.existsSync(path.join(vdir, 'nv.json')) ? vdir : null, maps, cars);
    for (const m of maps) fs.rmSync(m.from, { force: true });
    if (r.size > max) { fs.rmSync(tmp, { force: true }); console.warn(`warning: --hd-pack-file: the pack would be ${r.size} bytes, over the ${max} allowed (--hd-pack-max): no pack written`); process.exitCode = 1; return; }
    fs.renameSync(tmp, out);
    console.log(`HD texture pack (version ${r.version}${webp ? ', WebP' : ', UASTC'}): ${r.sets} texture sets, ${r.files} files${r.voices ? ` (${r.voices} of them the voices')` : ''}${r.maps ? `, ${r.maps} map file` : ''}${cars.length ? `, ${cars.length} car models` : ''}, ${r.size} bytes (${(r.size / 1e6).toFixed(1)} MB${Number.isFinite(max) ? ` of ${max}` : ''}), id ${r.id} -> ${path.relative(process.cwd(), out)}`);
}
async function hdPack() {
    const indexFile = path.join(WEB, 'assets', 'hd', 'index.json');
    // (round 22: the folder an unpacked HD texture pack lives in beside the browser HD build; empty in every build)
    writePlaceholder(path.join(DIST, 'hd', 'assets'));
    if (!fs.existsSync(indexFile)) await hdPackFile(null, null);
    if (!fs.existsSync(indexFile)) { console.warn('warning: web/assets/hd/index.json not found (run node web/tools/fetch_hd_assets.mjs): the HD edition without its pack'); return { html: '', bytes: 0, count: 0 }; }
    const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
    const out = path.join(DIST, 'hd', 'assets', 'hd');
    fs.rmSync(out, { recursive: true, force: true });
    let bytes = 0, count = 0;
    const textures = [];
    // (--hd-ai, round 20: the 2048 px texture files stay out; the AI enhancer makes them on the player's computer.
    // --hd-real N with it, round 21: the most-seen sets stay in as real files, see hdRealIds)
    const real = hdRealIds(index);
    await hdPackFile(index, real);
    for (const t of index.textures) {
        if (real && !real.has(t.id)) continue;
        const maps = [['col', t.col], ['nor', t.nor], ['ar', t.ar >= 1024 ? t.ar : 0]];
        let ok = true;
        for (const [k, res] of maps) {
            if (!res) continue;
            const from = path.join(WEB, 'assets', 'hd', 'tex', `${t.id}_${k}.ktx2`);
            if (!fs.existsSync(from)) { ok = false; break; }
        }
        if (!ok) { console.warn(`warning: HD texture set ${t.id} is incomplete: left out`); continue; }
        for (const [k, res] of maps) {
            if (!res) continue;
            const from = path.join(WEB, 'assets', 'hd', 'tex', `${t.id}_${k}.ktx2`);
            linkOrCopy(from, path.join(out, 'tex', `${t.id}_${k}.ktx2`));
            bytes += fs.statSync(from).size; count++;
        }
        textures.push({ ...t, ar: t.ar >= 1024 ? t.ar : 0 });
    }
    const models = [];
    for (const m of index.models || []) {
        const from = path.join(WEB, 'assets', 'hd', 'models', `${m.id}.glb`);
        if (!fs.existsSync(from)) continue;
        linkOrCopy(from, path.join(out, 'models', `${m.id}.glb`));
        bytes += fs.statSync(from).size; count++;
        models.push(m);
    }
    const json = JSON.stringify({ base: 'assets/hd/', textures, models }).replace(/</g, '\\u003c');
    return { html: `<script type="application/json" id="nh-hdpack">${json}</script>\n`, bytes, count, textures: textures.length, models: models.length };
}
// Round 20 (sbs-r20-npu): the AI texture enhancer (src/assets/aiupscale) in the Full and HD editions: the network's
// weights (web/vendor/aiupscale/sr2x-tex.srw, about 2.4 MB) and a small description; HD with --hd-ai also gets the
// colour sources made for it (web/assets/aisrc/<id>_col.webp, 1024 px, web/tools/aiupscale/make_aisrc.py) as files
// beside the page. --no-ai leaves it all out.
function aiBlocks(edition, hasAssets) {
    const wfile = path.join(WEB, 'vendor', 'aiupscale', 'sr2x-tex.srw');
    if (!hasAssets || !['full', 'hd'].includes(edition) || process.argv.includes('--no-ai') || !fs.existsSync(wfile)) return { html: '', bytes: 0 };
    const w = fs.readFileSync(wfile);
    const n = w.readUInt32LE(4);
    const wm = JSON.parse(w.subarray(8, 8 + n).toString('utf8'));
    const meta = { name: wm.name, licence: wm.licence, source: wm.source, sources: {} };
    let srcBytes = 0;
    const sdir = path.join(WEB, 'assets', 'aisrc');
    if (edition === 'hd' && process.argv.includes('--hd-ai') && fs.existsSync(sdir)) {
        const out = path.join(DIST, 'hd', 'assets', 'aisrc');
        fs.rmSync(out, { recursive: true, force: true });
        // (a set the pack has as real files needs no source for the AI)
        const hdIndex = path.join(WEB, 'assets', 'hd', 'index.json');
        const real = fs.existsSync(hdIndex) ? hdRealIds(JSON.parse(fs.readFileSync(hdIndex, 'utf8'))) : null;
        for (const f of fs.readdirSync(sdir).sort()) {
            const m = f.match(/^(.+)_col\.webp$/);
            if (!m) continue;
            if (real && real.has(m[1])) continue;
            const b = fs.readFileSync(path.join(sdir, f));
            linkOrCopy(path.join(sdir, f), path.join(out, f));
            meta.sources[m[1]] = { name: f, url: `assets/aisrc/${encodeURIComponent(f)}`, h: sha10(b) };
            srcBytes += b.length;
        }
    }
    const json = JSON.stringify(meta).replace(/</g, '\\u003c');
    return { html: `<script type="application/json" id="nh-ai">${json}</script>\n<script type="application/octet-stream" id="nh-ai-weights">${w.toString('base64')}</script>\n`, bytes: w.length, sources: Object.keys(meta.sources).length, srcBytes };
}
// ---- end of asset embedding ----

// The decoders (web/vendor/CODECS.md): embedded only when the build's assets need them
// (.ktx2 textures: the Basis transcoder; Draco- or meshopt-compressed models as the
// asset index says), or all of them with --codecs. Inert base64 blocks like the assets;
// the game runs them in a worker (src/assets/codecs.js).
function codecBlocks(indexFile, force, ai = false) {
    const want = { basis: force, draco: force, meshopt: force, aienc: ai };
    if (fs.existsSync(indexFile)) {
        const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
        if ((index.files || []).some((f) => /\.ktx2$/i.test(f.name || f.file || ''))) want.basis = true;
        for (const c of index.codecs || []) if (c in want) want[c] = true;
    }
    const V = path.join(WEB, 'vendor');
    const files = [];
    if (want.basis) files.push(['basis_transcoder.js', path.join(V, 'basis', 'basis_transcoder.js')], ['basis_transcoder.wasm', path.join(V, 'basis', 'basis_transcoder.wasm')]);
    if (want.draco) files.push(['draco_wasm_wrapper.js', path.join(V, 'draco', 'draco_wasm_wrapper.js')], ['draco_decoder.wasm', path.join(V, 'draco', 'draco_decoder.wasm')]);
    if (want.meshopt) files.push(['meshopt_decoder.js', path.join(V, 'meshopt', 'meshopt_decoder.module.js')]);
    // (round 20: the Basis Universal encoder, for the AI texture enhancer's KTX2 copies: src/assets/aiupscale)
    if (want.aienc) files.push(['basis_encoder.js', path.join(V, 'basis', 'basis_encoder.js')], ['basis_encoder.wasm', path.join(V, 'basis', 'basis_encoder.wasm')]);
    if (!files.length) return { html: '', bytes: 0, names: [] };
    let html = `<script type="application/json" id="nh-codecs">${JSON.stringify(want)}</script>\n`, bytes = 0;
    for (const [name, file] of files) {
        if (!fs.existsSync(file)) throw new Error(`decoder file ${path.relative(WEB, file)} is missing (see web/vendor/CODECS.md)`);
        let buf = fs.readFileSync(file);
        // (the meshopt decoder is an ES module: as a plain script it only loses its last line)
        if (name === 'meshopt_decoder.js') buf = Buffer.from(buf.toString('utf8').replace(/^export \{ MeshoptDecoder \};?\s*$/m, ''), 'utf8');
        html += `<script type="application/octet-stream" id="nh-codec-${name}">${buf.toString('base64')}</script>\n`;
        bytes += buf.length;
    }
    return { html, bytes, names: Object.keys(want).filter((k) => want[k]) };
}

// The people pack (web/assets/people/, written by web/tools/fetch_assets.mjs --only people):
// its own index and blocks, read by src/game/humanpack.js. A lite build has none and
// draws people as it did before.
function peopleBlocks(lite, hd = false) {
    const indexFile = path.join(WEB, 'assets', 'people', 'index.json');
    if (lite || process.argv.includes('--no-people') || !fs.existsSync(indexFile)) return { html: '', count: 0, bytes: 0 };
    const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
    const parts = [], files = [];
    let bytes = 0;
    index.files.push(...peopleModels());
    // (round 25) People HD's small part in the pack itself: the skin's detail and the fabrics at 1024 px, the brows and
    // lashes at 512 (web/tools/people_hd.py); the 2048 px skins stay out (HD edition: beside the page, peopleHdFiles)
    index.files.push(...peopleHdSmall(hd));
    index.files.forEach((f, i) => {
        const buf = fs.readFileSync(path.join(WEB, f.file));
        files.push({ name: f.name, id: `nhp${i}`, bytes: buf.length });
        parts.push(`<script type="application/octet-stream" id="nhp${i}">${buf.toString('base64')}</script>`);
        bytes += buf.length;
    });
    return { html: `<script type="application/json" id="nh-people">${JSON.stringify({ files })}</script>\n${parts.join('\n')}\n`, count: files.length, bytes };
}

// (round 25) People HD (web/assets/peoplehd/, made by web/tools/people_hd.py; not committed): the files that ride in the
// people pack of every edition that has one (Full, HD; Light and Mini through the Content pack).
// (the HD edition reads its shared layers from the files beside the page: only the brows and lashes ride in its pack)
function peopleHdSmall(hd = false) {
    const dir = path.join(WEB, 'assets', 'peoplehd'), ix = path.join(dir, 'index.json');
    if (process.argv.includes('--no-people-hd') || !fs.existsSync(ix)) return [];
    const index = JSON.parse(fs.readFileSync(ix, 'utf8'));
    const names = [...(hd ? [] : [index.detail[String(index.small)], index.fabric[String(index.small)]]), ...(index.brows || []), index.lashes].filter(Boolean);
    return names.filter((n) => fs.existsSync(path.join(dir, n))).map((n) => ({ name: n, file: path.relative(WEB, path.join(dir, n)).split(path.sep).join('/') }));
}
// (round 25) The HD edition's People HD files beside the page (web/dist/hd/assets/peoplehd/): the skin's detail and the
// fabrics at 2048 and 1024 px and the sixteen skins at 2048, streamed to the nearest people (src/game/peoplehd.js);
// the page lists them in <script id="nh-peoplehd">.
function peopleHdFiles() {
    const dir = path.join(WEB, 'assets', 'peoplehd'), ix = path.join(dir, 'index.json');
    if (process.argv.includes('--no-people-hd') || !fs.existsSync(ix)) { console.warn('warning: web/assets/peoplehd/ not found (run python3 -I web/tools/people_hd.py): the HD edition without its 2048 px people'); return { html: '', bytes: 0, count: 0 }; }
    const index = JSON.parse(fs.readFileSync(ix, 'utf8'));
    const out = path.join(DIST, 'hd', 'assets', 'peoplehd');
    fs.rmSync(out, { recursive: true, force: true });
    // (--people-hd-no-skins: the sixteen 2048 px skins stay out, 11.7 MB less beside the page: the nearest keep the
    // 1024 px skins with the 2048 px detail; for a desktop app that must stay under its size limit)
    const skins = process.argv.includes('--people-hd-no-skins') ? [] : index.skins;
    const names = [...Object.values(index.detail), ...Object.values(index.fabric), ...skins];
    let bytes = 0;
    for (const n of names) { const f = path.join(dir, n); linkOrCopy(f, path.join(out, n)); bytes += fs.statSync(f).size; }
    const list = { base: 'assets/peoplehd/', size: index.big, detail: index.detail, fabric: index.fabric, skins, skinNames: index.skinNames };
    return { html: `<script type="application/json" id="nh-peoplehd">${JSON.stringify(list).replace(/</g, '\u003c')}</script>
`, bytes, count: names.length };
}

// The Miami quarter's map data (web/models/miami/miami.bin.gz, from OpenStreetMap: map data
// (c) OpenStreetMap contributors, ODbL), in both builds: it is part of the map.
// src/world/miami/data.js unpacks it.
// (round 21) The other cities' map data (web/models/cities/<id>.bin.gz, made by web/tools/city/ from
// OpenStreetMap, ODbL): every city whose file is there is embedded, each in its own block
// (<script id="nh-city-<id>">); only the chosen city's is unpacked (src/world/miami/data.js). Full, HD
// and the tests' lite build only: the Light and Mini editions are Miami alone.
function cityBlocks(on) {
    const dir = path.join(WEB, 'models', 'cities'), out = { html: '', bytes: 0, ids: [] };
    if (!on || !fs.existsSync(dir)) return out;
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.bin.gz')).sort()) {
        const id = f.replace('.bin.gz', ''), buf = fs.readFileSync(path.join(dir, f));
        out.html += `<script type="application/octet-stream" id="nh-city-${id}">${buf.toString('base64')}</script>\n`;
        out.bytes += buf.length; out.ids.push(id);
    }
    return out;
}
// (round 31) --with-content: the Content pack's files embedded in the page (a test build, or an all-in-one file), each in
// its own block <script type="application/octet-stream" id="nh-content:<path>">; the game reads them through
// src/assets/content.js exactly as it reads the installed pack. Without the flag the page carries none of it.
async function contentBlocks(edition) {
    const out = { html: '', bytes: 0, regions: [], files: 0 };
    if (!process.argv.includes('--with-content')) return out;
    const { collect } = await import(pathToFileURL(path.join(WEB, 'tools', 'packs', 'content.mjs')).href);
    const { REGION_IDS } = await import(pathToFileURL(path.join(WEB, 'src', 'core', 'city.js')).href);
    const files = await collect({ edition: edition === 'mini' ? 'mini' : edition === 'light' ? 'light' : 'full' });
    for (const f of files) {
        // The Full pack's car bodies come as { path, file } with no bytes; nothing reads embedded cars (assets/carpack.js
        // reads only an installed pack), so they are left out of the page instead of 117 MB of unused base64.
        if (!f.bytes) continue;
        out.html += `<script type="application/octet-stream" id="nh-content:${f.path}">${Buffer.from(f.bytes).toString('base64')}</script>\n`;
        out.bytes += f.bytes.length; out.files++;
        const m = /^city\/([a-z]+)\.bin\.gz$/.exec(f.path); if (m && REGION_IDS.includes(m[1])) out.regions.push(m[1]);
    }
    return out;
}
function miamiBlock() {
    const f = path.join(WEB, 'models', 'miami', 'miami.bin.gz');
    if (!fs.existsSync(f)) return { html: '', bytes: 0 };
    const buf = fs.readFileSync(f);
    return { html: `<script type="application/octet-stream" id="nh-miami">${buf.toString('base64')}</script>\n`, bytes: buf.length };
}

// Round 5 people models (web/models/people/, committed; made by the Blender scripts in
// web/tools/blender/people/): baked folds, seams and shadows for the outfits, the skin and the
// far level, and the shoes. They ride in the people pack's own index (humanpack.js reads
// every .webp into its images and every .glb into its models), so a build without the pack
// (lite) has none of them either.
function peopleModels() {
    const dir = path.join(WEB, 'models', 'people');
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter((n) => /\.(webp|glb)$/.test(n)).sort().map((n) => ({ name: n, file: path.relative(WEB, path.join(dir, n)).split(path.sep).join('/') }));
}

// The building kit (web/models/buildings/kit.glb and kit2.glb, made by web/tools/blender/buildings/make_kit.py, make_kit2.py): inert blocks,
// read by src/world/kit/pieces.js. In every build, the lite one too (it is small); --no-bkit leaves it out.
function buildingKit() {
    const file = path.join(WEB, 'models', 'buildings', 'kit.glb');
    if (process.argv.includes('--no-bkit') || !fs.existsSync(file)) return { html: '', bytes: 0 };
    const buf = fs.readFileSync(file);
    let html = `<script type="application/octet-stream" id="nh-bkit">${buf.toString('base64')}</script>\n`, bytes = buf.length;
    // the second file (kit2.glb, make_kit2.py: Art Deco details, shop fronts, rooftop plant, the Keys and the Everglades), its own block nh-bkit2
    const file2 = path.join(WEB, 'models', 'buildings', 'kit2.glb');
    if (fs.existsSync(file2)) { const b2 = fs.readFileSync(file2); html += `<script type="application/octet-stream" id="nh-bkit2">${b2.toString('base64')}</script>\n`; bytes += b2.length; }
    return { html, bytes };
}

function safeForScriptTag(js) {
    return js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
}

async function main() {
    const t0 = Date.now();
    // (round 31) --packs --edition full|light|mini [--kind content,hd,opt,mp] [--out <folder>]: the optional packs of one
    // edition, from their collectors (web/tools/packs/<kind>.mjs), each under its cap (src/assets/pack_format.js PACK_CAPS)
    if (process.argv.includes('--packs')) {
        const { cli } = await import('./tools/packs/build_packs.mjs');
        await cli(process.argv.slice(2).filter((a) => a !== '--packs'));
        return;
    }
    // (round 24) --look-pack [path]: only the Look pack for Light and Mini (web/tools/lookpack.mjs), no page
    const lp = process.argv.indexOf('--look-pack');
    if (lp >= 0) {
        const arg = process.argv[lp + 1], out = arg && !arg.startsWith('--') ? path.resolve(arg) : LOOK_DEFAULT;
        const r = writeLookPack(out);
        console.log(`wrote ${path.relative(process.cwd(), out)}: ${r.size} bytes (${(r.size / 1e6).toFixed(2)} MB of the ${LOOK.CAP.toLocaleString('en-US')} allowed), ${r.files} files, ${r.sets} texture sets, id ${r.id}`);
        return;
    }
    // (round 26) --pack [path]: the one pack for Light and Mini (the Look and Content packs in one file, web/tools/lookpack.mjs)
    const op = process.argv.indexOf('--pack');
    if (op >= 0) {
        const arg = process.argv[op + 1], out = arg && !arg.startsWith('--') ? path.resolve(arg) : PACK_DEFAULT;
        const r = writeOnePack(out, { people: !process.argv.includes('--no-people') });
        console.log(`wrote ${path.relative(process.cwd(), out)}: ${r.size} bytes (${(r.size / 1e6).toFixed(2)} MB of the ${LOOK.CAP.toLocaleString('en-US')} allowed), ${r.files} files: cities ${r.cities.join(', ')} (${(r.cityBytes / 1e6).toFixed(2)} MB), people ${r.peopleIn ? (r.pplBytes / 1e6).toFixed(2) + ' MB' : 'not in it'}, look ${r.sets} texture sets (${(r.lookBytes / 1e6).toFixed(2)} MB), id ${r.id}`);
        return;
    }
    // (round 24) --content-pack [path]: only the Content pack for Light and Mini (the other cities and the people)
    const cp = process.argv.indexOf('--content-pack');
    if (cp >= 0) {
        const arg = process.argv[cp + 1], out = arg && !arg.startsWith('--') ? path.resolve(arg) : CONTENT_DEFAULT;
        const r = writeContentPack(out);
        console.log(`wrote ${path.relative(process.cwd(), out)}: ${r.size} bytes (${(r.size / 1e6).toFixed(2)} MB of the ${LOOK.CAP.toLocaleString('en-US')} allowed), ${r.files} files, cities ${r.cities.join(', ')}, id ${r.id}`);
        return;
    }
    const three = await threeSource();
    const { js, modules } = bundle(path.join(SRC, 'main.js'), wrapThree(three.text));
    let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(SRC, 'style.css'), 'utf8');
    const boot = fs.readFileSync(path.join(SRC, 'boot.js'), 'utf8');
    const stamp = new Date().toISOString().slice(0, 10);
    html = html.replace('/*__STYLE__*/', () => css);
    html = html.replace('/*__BOOT__*/', () => safeForScriptTag(boot));
    const cars = carModels();
    if (cars.count) console.log(`embedding ${cars.count} car model(s) from assets/cars (${(cars.bytes / 1048576).toFixed(2)} MB gzipped, before base64)`);
    const veh = vehicleModels();
    if (veh.ao || veh.glb) console.log(`embedding vehicle models: shading for ${veh.ao} car bodies, ${veh.glb} model file(s) (${(veh.bytes / 1048576).toFixed(2)} MB before base64)`);
    const world = worldModels();
    if (world.count) console.log(`embedding ${world.count} world model file(s) from models/world (${(world.bytes / 1024).toFixed(0)} KB)`);
    // (PERF r12: which edition this file is: 'full', 'light' (--light) or 'lite' (--lite, the tests' build))
    const mini = process.argv.includes('--mini');
    const hd = process.argv.includes('--hd');
    const edition = mini ? 'mini' : hd ? 'hd' : process.argv.includes('--light') ? 'light' : process.argv.includes('--lite') ? 'lite' : 'full';
    // (--mini: every character past Latin-1 in the game's code written as a \\u escape: the 91 such characters
    // (ticks, stars, arrows in strings and comments) made the browser keep the whole 12 MB script as two bytes a
    // character, twice: the page's text and the script engine's copy of the source)
    const cities = cityBlocks(edition === 'full' || edition === 'hd' || edition === 'lite');
    const content = await contentBlocks(edition);
    if (content.files) { cities.ids.push(...content.regions); console.log(`embedding the Content pack: ${content.files} files, ${(content.bytes / 1e6).toFixed(2)} MB (regions: ${content.regions.join(', ') || 'none'})`); }
    // (round 22: the version the support report shows: the build's date and a short hash of the game's code)
    const version = `${stamp}.${crypto.createHash('sha256').update(cars.js + veh.js + world.js + js).digest('hex').slice(0, 8)}`;
    // (round 30) --signal-url https://...: the multiplayer room server (server/cloudflare/ or server/signal.mjs); without
    // it (the default) the game never contacts one (src/net/signal.js)
    const si2 = process.argv.indexOf('--signal-url');
    const signalUrl = si2 > 0 && /^https:\/\/[a-z0-9.-]+(:\d+)?(\/[a-z0-9._~/-]*)?$/i.test(process.argv[si2 + 1] || '') ? process.argv[si2 + 1] : '';
    if (si2 > 0 && !signalUrl) console.warn('warning: --signal-url needs an https:// address: left out');
    const code = `${signalUrl ? `window.__NH_SIGNAL=${JSON.stringify(signalUrl)};` : ''}window.__NH_BUILD=${JSON.stringify(version)};window.__NH_EDITION=${JSON.stringify(edition)};window.__NH_VOICES=${fs.existsSync(path.join(WEB, 'assets', 'voices', 'nv.json')) && !process.argv.includes('--no-voices') ? 1 : 0};window.__NH_CITIES=${JSON.stringify(cities.ids)};\n` + cars.js + veh.js + world.js + js;
    html = html.replace('/*__GAME__*/', () => safeForScriptTag(mini ? code.replace(/[^\x00-\xff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) : code));
    if (html.includes('/*__')) throw new Error('index.html: placeholder left unreplaced');
    // (the Mini edition is built like the lite one: no assets, no people pack)
    const lite = process.argv.includes('--lite') || mini;
    // PERF r12: --light, the player's Light edition for weaker computers: the small asset profile (textures at
    // half size or less, lighter models), no people pack (the game's own figures), written as
    // SBS-SandboxSimulator-Light.html
    const light = process.argv.includes('--light');
    const si = process.argv.indexOf('--size');
    const size = light ? 'small' : si > 0 ? process.argv[si + 1] : DEFAULT_SIZE;
    if (!/^[a-z]+$/.test(size || '')) throw new Error('--size needs a profile name (small, standard, large)');
    if (hd) fs.rmSync(path.join(DIST, 'hd', 'assets', 'core'), { recursive: true, force: true });
    const assets = assetBlocks(lite, size, hd);
    const hdp = hd ? await hdPack() : { html: '', bytes: 0, count: 0 };
    const phd = hd ? peopleHdFiles() : { html: '', bytes: 0, count: 0 };
    if (phd.count) console.log(`HD: People HD, ${phd.count} files beside the page (${(phd.bytes / 1048576).toFixed(1)} MB) in web/dist/hd/assets/peoplehd/`);
    if (hd) console.log(`HD: ${assets.count} files of the full build beside the page (${(assets.bytes / 1048576).toFixed(1)} MB), HD pack ${hdp.textures || 0} texture sets and ${hdp.models || 0} models (${hdp.count} files, ${(hdp.bytes / 1048576).toFixed(1)} MB) in web/dist/hd/assets/`);
    if (!html.includes('<!--__ASSETS__-->')) throw new Error('index.html: the assets placeholder is missing');
    const [head, tail] = html.split('<!--__ASSETS__-->');
    fs.mkdirSync(DIST, { recursive: true });
    // SBS-SandboxSimulator.html (-lite, -small, -large). The game was called Neon Harbor:
    // the same file is also written under the old name until every script that opens
    // it has moved over.
    const suffix = mini ? '-Mini' : hd ? '-HD' : lite ? '-lite' : light ? '-Light' : size === DEFAULT_SIZE ? '' : `-${size}`;
    const outFile = path.join(DIST, `SBS-SandboxSimulator${suffix}.html`);
    const oldFile = path.join(DIST, `NeonHarbor${suffix}.html`);
    // written in pieces: the whole page would be a string of over 100 MB
    const fd = fs.openSync(outFile, 'w');
    const ai = aiBlocks(edition, assets.count > 0);
    if (ai.bytes) console.log(`embedding the AI texture enhancer: weights ${(ai.bytes / 1048576).toFixed(2)} MB${ai.sources ? `, ${ai.sources} colour sources beside the page (${(ai.srcBytes / 1048576).toFixed(1)} MB)` : ''}`);
    const codecs = lite ? { html: '', bytes: 0, names: [] } : codecBlocks(path.join(WEB, 'assets', size, 'index.json'), process.argv.includes('--codecs'), !!ai.bytes || edition === 'hd');      // (round 26: HD always carries the Basis Universal 2 encoder: the pack's WebP sets are made into GPU textures with it, assets/codecs.js encodePackImage)
    if (codecs.names.length) console.log(`embedding decoders: ${codecs.names.join(', ')} (${(codecs.bytes / 1024).toFixed(0)} KB before base64)`);
    const people = peopleBlocks(lite || light, hd);
    const bkit = buildingKit();
    if (bkit.bytes) console.log(`embedding the building kit (${(bkit.bytes / 1024).toFixed(0)} KB)`);
    // (the Mini edition has no Miami quarter: its map data stays out of the file)
    const miami = mini ? { html: '', bytes: 0 } : miamiBlock();
    fs.writeSync(fd, head); fs.writeSync(fd, miami.html); fs.writeSync(fd, cities.html); fs.writeSync(fd, content.html); fs.writeSync(fd, codecs.html); fs.writeSync(fd, ai.html); fs.writeSync(fd, assets.html); fs.writeSync(fd, hdp.html); fs.writeSync(fd, phd.html); fs.writeSync(fd, people.html); fs.writeSync(fd, bkit.html); fs.writeSync(fd, tail);
    fs.closeSync(fd);
    fs.copyFileSync(outFile, oldFile);
    // Round 22 (voices): the neural voices' files (web/assets/voices/, from web/tools/voices/fetch_voices.mjs) go beside
    // the page as web/dist/voices/, with the worker written from this build's code (src/audio/neuralvoice). The page
    // reads them when it is served by the desktop app or over http; never inside the page (they are about 40 MB).
    if ((edition === 'full' || edition === 'hd' || edition === 'lite') && !process.argv.includes('--no-voices')) {
        const nv = nvCopyVoices(path.join(WEB, 'assets', 'voices'), path.join(DIST, 'voices'));
        if (nv.count) console.log(`neural voices: ${nv.count} files beside the page in web/dist/voices/ (${(nv.bytes / 1048576).toFixed(1)} MB)`);
    }
    const mb = (fs.statSync(outFile).size / 1048576).toFixed(2);
    console.log(`wrote ${path.relative(process.cwd(), outFile)} (and a copy as ${path.basename(oldFile)}): ${mb} MB, ${modules} modules + three.js (${three.from}), ${assets.count ? `${assets.count} asset files (${(assets.bytes / 1048576).toFixed(1)} MB before base64)` : 'no assets'}${people.count ? `, people pack ${(people.bytes / 1048576).toFixed(1)} MB` : ''}${miami.bytes ? `, Miami map data ${(miami.bytes / 1048576).toFixed(2)} MB` : ''} in ${Date.now() - t0} ms`);
}

main().catch((e) => {
    console.error('build failed:', e.message);
    process.exit(1);
});
