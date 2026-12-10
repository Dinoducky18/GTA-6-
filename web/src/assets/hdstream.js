// The HD edition's asset pack, streamed (desktop app only: window.__NH_EDITION === 'hd').
//
// web/build.mjs --hd writes the pack's list into the page (<script id="nh-hdpack">) and copies its files
// next to the game (app://hd/assets/hd/...). Nothing of it is read at the start. While the game runs, this
// file decides every half second what is NEEDED near the camera and brings that in, within a memory
// budget per quality level, dropping what was least recently needed when the budget is full:
//
//   texture sets   the same photographed surfaces as the full build, from 2K / 4K originals (UASTC:
//                  near-lossless, transcoded in the codec worker to BC7 / BC5 / ASTC). They go into
//                  fixed "slots" of a few array textures made once at the start (so their graphics memory
//                  is known and bounded); a set in a slot is drawn from it instead of its 1K layer of the
//                  full build's arrays (world/pbr/inject.js SURF_GLSL, the uSI[layer].w code). Need: the
//                  kind of district at 13 points round the camera (the roads always), weighted by distance.
//   models         HD variants of the props the game already places (assets_hd.config.mjs `of`): when a
//                  chunk near the camera holds a model that has variants, they are read; once one is on
//                  the card, a share of that model's places in the live chunks show the variant instead
//                  (world/pbr/props.js wraps the model's field). Unneeded variants leave the card again.
//
// One texture map (all its mip levels) is sent to the card per frame at most; the bytes waiting between
// fetch, transcode and upload are bounded too (heap). State for the tests and the frame counter:
// window.__NH_PBR.hd (HD below): slots, resident sets and models, bytes, evictions, the longest step.

import * as THREE from 'three';
import { gpuFormats, pickTarget } from './ktx2.js';
import { transcodeKtx2, hasCodec, encodePackImage, canEncodePackImages, warmPackImages } from './codecs.js';
import { fetchBytes } from './store.js';
import { loadModelBytes } from './models.js';
import { textureTier } from './textures.js';
import { DISTRICTS, D } from '../world/plan.js';
import { inKeysZone } from '../world/keys/keysplan.js';
import { aiPackTextures, aiSetReady, aiBytes, aiMayLoad } from './aiupscale/index.js';
import { hdPackTextures, hdPackBytes } from './hdpack.js';

// Per quality level: texture slots (2048 px colour, normal map, 1024 px occlusion + roughness), 4096 px
// colour slots for the three most-seen sets (HD only), HD model variants on the card at once, the
// graphics memory the models may take (MB), the bytes that may wait between fetch and upload (MB).
export const HD_BUDGET = {
    verylow: null,
    low: null,
    medium: { slots: 8, size: 1024, nor: false, ar: false, hero: 0, models: 10, modelMB: 96, heapMB: 64 },
    high: { slots: 16, size: 2048, nor: true, ar: true, hero: 0, models: 24, modelMB: 256, heapMB: 160 },
    ultra: { slots: 24, size: 2048, nor: true, ar: true, hero: 0, models: 40, modelMB: 400, heapMB: 256 },
    hd: { slots: 40, size: 2048, nor: true, ar: true, hero: 0, models: 64, modelMB: 640, heapMB: 384 },
};

// What each kind of district wants (by `use`); the roads' and pavements' sets are always wanted.
const ALWAYS = ['asphalt', 'asphaltOld', 'pavement', 'kerb', 'asphaltWorn', 'pavementOld', 'grass', 'roadDamaged'];
const BY_KIND = {
    centre: ['plaster', 'concrete', 'stucco', 'stuccoRough', 'renderPainted', 'cladding', 'brickPainted', 'plazaStone', 'pavers', 'hexPaving', 'metal', 'cobble', 'roofing', 'floorTiles', 'floorMarble', 'floorTerrazzo', 'floorConcrete2', 'wallPaint'],
    old: ['brick', 'brickOld', 'brickBrown', 'brickYellow', 'brickWhite', 'cobble', 'plasterYellow', 'plasterWeathered', 'plasterCracked', 'roofOld', 'rooftile', 'paving', 'brickPavers', 'floorWood', 'floorWoodOld', 'floorMosaic', 'wallTiles'],
    homes: ['stucco', 'stuccoRough', 'siding', 'sidingWeathered', 'rooftile', 'roofSpanish', 'slate', 'roofSlate2', 'grassLeafy', 'wood', 'brickPavers', 'concreteBlock', 'renderPainted', 'floorParquet', 'floorTilesLarge', 'carpet', 'wallPaint', 'floorWood'],
    shore: ['sand', 'sandWet', 'sandCoast', 'deck', 'coralStone', 'planksDark', 'wood', 'concreteBlock', 'stucco'],
    industry: ['corrugated', 'corrugatedRust', 'container', 'rust', 'metalPlate', 'roofMetal', 'concreteFloor', 'brickFactory', 'roofing', 'gravel', 'concreteBlock', 'floorRubber'],
    country: ['dryGrass', 'forest', 'forestLeaves', 'forestFloor', 'dirt', 'mud', 'gravel', 'desert', 'rock', 'rockDark', 'bark', 'grassLeafy', 'wood', 'siding'],
    swamp: ['swampMud', 'swampLeaves', 'mud', 'forestFloor', 'bark', 'deck'],
    keys: ['coralGround', 'coralGravel', 'rockCoast', 'coralStone', 'sandCoast', 'sandWet', 'deck', 'stucco'],
};
const KIND_GROUP = {
    downtown: 'centre', midtown: 'centre', towers: 'centre', civic: 'centre', deco: 'centre', beach: 'shore', marina: 'shore',
    old: 'old', blocks: 'old', villas: 'homes', suburb: 'homes', village: 'homes', town: 'homes',
    docks: 'industry', industry: 'industry', foundry: 'industry', port: 'industry', airport: 'industry', airfield: 'country',
    farm: 'country', ridge: 'country', forest: 'country', woods: 'country', golf: 'country', quarry: 'country',
    glades: 'swamp', cypress: 'swamp', mangrove: 'swamp',
};
const HERO_USES = new Set(['asphalt', 'pavement', 'brick']);
// (round 20: the full edition with AI textures uses the same slots for the AI copies only: colour at High, colour and
// normal maps at Ultra; no models. The HD edition keeps HD_BUDGET.)
export const AI_BUDGET = {
    high: { slots: 16, size: 2048, nor: false, ar: false, hero: 0, models: 0, modelMB: 0, heapMB: 96 },
    ultra: { slots: 24, size: 2048, nor: true, ar: false, hero: 0, models: 0, modelMB: 0, heapMB: 160 },
};

export const HD = {
    on: false, budget: null, level: '', reason: '',
    slots: 0, size: 0, heroSlots: 0, format: '', gpuBytes: 0,
    sets: [], resident: 0, loads: 0, evictions: 0, uploads: 0, uploadBytes: 0,
    models: [], modelsResident: 0, modelLoads: 0, modelEvictions: 0, modelGpuBytes: 0,
    pendingBytes: 0, peakPendingBytes: 0, maxStepMs: 0, fetchMs: 0, transcodeMs: 0, lastNeed: [], lastWant: [],
};
// What the slots want near the camera now, most wanted first (uses), for the AI enhancer's order.
export function hdWantOrder() { return HD.lastWant || []; }

let P = null, R = null, pack = null, caps = null, utils = null;
let arrays = null;                 // { col, nor, ar, hero } CompressedArrayTextures, the slots
let freeSlots = [], freeHero = [];
const queue = [];                  // uploads waiting: { set, map, levels }
let busy = 0, lastNeedAt = 0, frameNo = 0, lastModelNeed = 0;
let lastFrameAt = 0, frameEma = 16.7, heldFrames = 0;

function readPack() {
    try {
        const el = typeof document !== 'undefined' && document.getElementById('nh-hdpack');
        return el ? JSON.parse(el.textContent) : null;
    } catch (e) { return null; }
}
const blockBytes = (fmt, w, h) => Math.max(1, Math.ceil(w / 4)) * Math.max(1, Math.ceil(h / 4)) * (fmt === 'BC1' ? 8 : 16);

// One array of `n` slots at `size` px, its storage made on the card now (only one layer's bytes are given:
// three.js allocates every layer with texStorage3D and uploads layer 0; the rest are filled by uploadLayer).
function slotArray(target, size, n, srgb, aniso) {
    const mipmaps = [];
    for (let w = size; w >= 1; w >>= 1) mipmaps.push({ data: new Uint8Array(blockBytes(target.name, w, w)), width: w, height: w });
    const tex = new THREE.CompressedArrayTexture(mipmaps, size, size, n, target.format, THREE.UnsignedByteType);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = false; tex.anisotropy = aniso; tex.flipY = false;
    tex.addLayerUpdate(0);
    tex.needsUpdate = true;
    R.initTexture(tex);
    for (const m of tex.mipmaps) m.data = new Uint8Array(0);        // (nothing kept in memory)
    tex.userData.hd = { target, size, n, bytes: mipmaps.reduce((a, m) => a + blockBytes(target.name, m.width, m.height), 0) * n };
    HD.gpuBytes += tex.userData.hd.bytes;
    return tex;
}

// One layer of a slot array, every mip level, straight to the card (compressedTexSubImage3D).
// (round 22) A map goes to the card a piece at a time: the small mip levels first, then the largest in bands, and no
// more in one frame than UP_MS of this thread's time or UP_BYTES (one frame used to carry a whole 2048 px map with
// every level: 5 MB and more handed to the graphics process in a single frame). job.up keeps where it is.
const UP_MS = 2.5, UP_BYTES = 1 << 20;
function uploadLayer(tex, layer, levels, job = null, block = 4) {
    const gl = R.getContext(), props = R.properties.get(tex);
    if (!props.__webglTexture) return true;
    const glFormat = utils.convert(tex.format, tex.colorSpace);
    R.state.bindTexture(gl.TEXTURE_2D_ARRAY, props.__webglTexture);
    if (tex.userData.hd && tex.userData.hd.target.name === 'RGBA8') job = null;      // (not in blocks: whole, as before)
    const n = Math.min(levels.length, tex.mipmaps.length);
    const up = job ? (job.up || (job.up = { i: n - 1, y: 0 })) : { i: n - 1, y: 0 };
    const t0 = performance.now();
    let bytes = 0;
    while (up.i >= 0) {
        const lv = levels[up.i], rowBytes = lv.data.byteLength / Math.max(1, Math.ceil(lv.height / block));       // (bytes of one row of blocks)
        const whole = up.y === 0 && (!job || lv.data.byteLength <= UP_BYTES - bytes);
        if (whole) { gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, up.i, 0, 0, layer, lv.width, lv.height, 1, glFormat, lv.data); bytes += lv.data.byteLength; up.i--; }
        else {
            // a band of whole rows of blocks
            const rowsLeft = Math.ceil((lv.height - up.y) / block), rows = Math.max(1, Math.min(rowsLeft, Math.floor((UP_BYTES - bytes) / rowBytes) || 1));
            const h = Math.min(lv.height - up.y, rows * block), o = (up.y / block) * rowBytes;
            gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, up.i, 0, up.y, layer, lv.width, h, 1, glFormat, lv.data.subarray(o, o + rows * rowBytes));
            bytes += rows * rowBytes; up.y += h;
            if (up.y >= lv.height) { up.i--; up.y = 0; }
        }
        if (job && up.i >= 0 && (bytes >= UP_BYTES || performance.now() - t0 > UP_MS)) break;
    }
    HD.uploadBytes += bytes;
    const ms = performance.now() - t0;
    if (ms > (HD.maxUploadMs || 0)) HD.maxUploadMs = ms;
    if (up.i >= 0) return false;
    HD.uploads++;
    return true;
}

export function hdInit(pbr, renderer, settings) {
    P = pbr; R = renderer;
    pack = readPack();
    const level = settings.quality;
    HD.level = level;
    // (round 20: the AI copies of the sets the pack has no file for: src/assets/aiupscale)
    const aiTex = aiPackTextures(pbr);
    const isHD = typeof window !== 'undefined' && window.__NH_EDITION === 'hd';
    // (round 22: the sets of an installed HD texture pack, assets/hdpack.js: real 2048 px files, so they come before
    // the AI copies; a set the build itself has as a file stays the build's)
    const pkTex = hdPackTextures();
    if (pkTex.length) {
        if (!pack) pack = { base: 'assets/hd/', textures: [], models: [] };
        const have = new Set(pack.textures.map((t) => t.use));
        pack.textures = pack.textures.concat(pkTex.filter((t) => !have.has(t.use)));
    }
    if (aiTex.length) {
        if (!pack) pack = { base: 'assets/hd/', textures: [], models: [] };
        const have = new Set(pack.textures.map((t) => t.use));
        pack.textures = pack.textures.concat(aiTex.filter((t) => !have.has(t.use)));
    }
    const B = (isHD ? HD_BUDGET : AI_BUDGET)[level] || null;
    if (!pack) { HD.reason = 'no HD pack in this build'; return; }
    if (!B) { HD.reason = `quality ${level}: the HD pack is off at this level`; return; }
    if (!hasCodec('basis')) { HD.reason = 'no Basis transcoder'; return; }
    caps = gpuFormats(renderer);
    const tcol = pickTarget(caps, { srgb: true }), txy = pickTarget(caps, { twoChannel: true });
    if (tcol.name === 'RGBA8') { HD.reason = 'this graphics chip has no compressed texture format'; return; }
    utils = new THREE.WebGLUtils(renderer.getContext(), renderer.extensions);
    HD.budget = B;
    const aniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    const byUse = new Map(pack.textures.map((t) => [t.use, t]));
    // the sets this build has a layer for (world/pbr: P.surf.L), with their HD files
    HD.sets = [];
    for (const [use, layer] of Object.entries(P.surf.L)) {
        const t = byUse.get(use);
        if (!t) continue;
        // (round 26: a WebP set of the pack needs the encoder: without it, the set is left to the AI copy or the build's own)
        if (t.enc === 'webp' && !canEncodePackImages()) continue;
        // (a WebP set's colour may be stored smaller than its slot, a roof's 1024 px: the worker enlarges it, so it counts as the slot's)
        HD.sets.push({ use, id: t.id, layer, cls: t.cls, col: t.enc === 'webp' ? Math.max(t.col, B.size) : t.col, nor: t.nor, ar: t.ar, enc: t.enc || 'uastc', ai: !!t.ai, pk: !!t.pk, slot: -1, hero: -1, state: 'out', score: 0, need: 0, used: 0, maps: 0, want: 0 });
    }
    // (round 26: the picture worker for the pack's WebP sets, started while the game is still loading)
    if (HD.sets.some((x) => x.enc === 'webp')) warmPackImages();
    arrays = { col: slotArray(tcol, B.size, B.slots, true, aniso) };
    if (B.nor) arrays.nor = slotArray(txy, B.size, B.slots, false, aniso);
    if (B.ar) arrays.ar = slotArray(txy, B.size / 2, B.slots, false, Math.min(aniso, 4));
    if (B.hero) arrays.hero = slotArray(tcol, 4096, B.hero, true, aniso);
    freeSlots = Array.from({ length: B.slots }, (_, i) => i);
    freeHero = Array.from({ length: B.hero }, (_, i) => i);
    Object.assign(HD, { on: true, slots: B.slots, size: B.size, heroSlots: B.hero, format: `${tcol.name} + ${txy.name}`, channels: txy.channels });
    P.hd = { arrays, channels: txy.channels, hero: !!arrays.hero, HD };
    // the models
    HD.models = (pack.models || []).map((m) => ({ ...m, state: 'out', need: 0, used: 0, gpuBytes: 0, names: [] }));
    P.hdVariants = new Map();
    for (const m of HD.models) for (const base of m.of || []) (P.hdVariants.get(base) || P.hdVariants.set(base, []).get(base)).push(m);
    HD.tier = textureTier(settings);
    HD.base = pack.base || 'assets/hd/';
    if (typeof window !== 'undefined') {
        window.__NH_HD = HD;
        // (the tests: bring in what is needed at a place, as fast as the budget allows; returns hdReport())
        window.__NH_HD_settle = (ms = 60000, x = null, z = null) => (HD.city ? hdSettle(HD.city, x === null ? HD.city.hdCam : { x, y: 0, z }, ms) : Promise.resolve(hdReport()));
        window.__NH_HD_report = hdReport;
    }
}

// ---------------------------------------------------------------- need
function needAt(plan, x, z, w, score) {
    let kind = null;
    try { const d = plan.district(x, z); kind = d !== D.SEA && DISTRICTS[d] ? DISTRICTS[d].kind : null; } catch (e) { kind = null; }
    let group = kind && KIND_GROUP[kind];
    try { if (plan.swampAt && plan.swampAt(x, z) > 0.3) group = 'swamp'; } catch (e) { /* no swamp here */ }
    if (group) for (const u of BY_KIND[group]) score.set(u, (score.get(u) || 0) + w);
}
// (round 26) Where the camera is going: its speed over the last half seconds (metres a second, smoothed). The places
// 3 s and 7 s ahead along it are asked too, so that what the road ahead needs is on the card before the car is there.
const motion = { x: 0, z: 0, t: 0, vx: 0, vz: 0 };
function track(cam) {
    const now = performance.now(), dt = (now - motion.t) / 1000;
    if (motion.t && dt > 0.05 && dt < 3) {
        const k = Math.min(1, dt / 1.5);
        motion.vx += ((cam.x - motion.x) / dt - motion.vx) * k; motion.vz += ((cam.z - motion.z) / dt - motion.vz) * k;
        if (Math.hypot(motion.vx, motion.vz) > 120) { motion.vx = 0; motion.vz = 0; }        // (a jump: a teleport, a new game)
    }
    motion.x = cam.x; motion.z = cam.z; motion.t = now;
}
function computeNeed(city, cam) {
    const score = new Map();
    for (const u of ALWAYS) score.set(u, 3);
    const plan = city.plan;
    if (plan) {
        needAt(plan, cam.x, cam.z, 2, score);
        for (const [r, w] of [[60, 1.2], [160, 0.7]]) for (let a = 0; a < 6; a++) needAt(plan, cam.x + Math.cos(a * 1.047 + r) * r, cam.z + Math.sin(a * 1.047 + r) * r, w, score);
        // (round 26: ahead of the camera when it moves)
        if (!HD.override && Math.hypot(motion.vx, motion.vz) > 4) for (const [t, w] of [[3, 1.4], [7, 0.9]]) needAt(plan, cam.x + motion.vx * t, cam.z + motion.vz * t, w, score);
    }
    if (inKeysZone(cam.x, cam.z)) for (const u of BY_KIND.keys) score.set(u, (score.get(u) || 0) + 2);
    const cls = { hero: 1.5, hero2: 1.2, std: 1, minor: 0.8, x: 0.9 };
    const now = performance.now();
    for (const s of HD.sets) {
        s.score = (score.get(s.use) || 0) * (cls[s.cls] || 1);
        if (s.score > 0) s.used = now;
    }
    const all = HD.sets.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
    HD.lastWant = all.map((s) => s.use);        // (the AI enhancer makes the most wanted first)
    const want = all.filter((s) => !s.ai || aiSetReady(s.id)).slice(0, HD.slots);
    HD.lastNeed = want.map((s) => s.use);
    return want;
}

// ---------------------------------------------------------------- texture sets in and out
function evictSet(s) {
    if (s.state === 'out') return;
    const info = P.surf.info[s.layer];
    if (info) info.w = 0;
    if (s.slot >= 0) freeSlots.push(s.slot);
    if (s.hero >= 0) freeHero.push(s.hero);
    s.slot = -1; s.hero = -1; s.state = 'out'; s.maps = 0;
    HD.evictions++; HD.resident = HD.sets.filter((x) => x.state === 'in').length;
}
function code(s) {
    // bits 0-7: slot + 1; bit 8: an HD normal map; bit 9: HD occlusion + roughness; bits 10-12: 4096 px colour slot + 1
    return (s.slot + 1) + (s.nor && arrays.nor ? 256 : 0) + (s.ar >= HD.size / 2 && arrays.ar ? 512 : 0) + (s.hero >= 0 ? (s.hero + 1) * 1024 : 0);
}
async function loadSet(s) {
    s.state = 'loading';
    busy++;
    const B = HD.budget;
    const maps = [['col', s.hero >= 0 ? 4096 : HD.size, s.col, arrays.col]];
    if (s.nor && arrays.nor) maps.push(['nor', HD.size, s.nor, arrays.nor]);
    if (s.ar >= HD.size / 2 && arrays.ar) maps.push(['ar', HD.size / 2, s.ar, arrays.ar]);
    s.want = maps.length;
    try {
        for (const [map, size, stored, tex] of maps) {
            if (s.state !== 'loading') break;
            const t0 = performance.now();
            const bytes = s.ai ? await aiBytes(s.id, map) : s.pk ? await hdPackBytes(s.id, map) : await fetchBytes(`${HD.base}tex/${s.id}_${map}.ktx2`);
            HD.fetchMs += performance.now() - t0;
            const skip = Math.max(0, Math.round(Math.log2(stored / size)));
            const target = map === 'col' ? (s.hero >= 0 ? arrays.hero : tex).userData.hd.target : tex.userData.hd.target;
            const t1 = performance.now();
            // (round 26: a set of the rebuilt pack is WebP: decoded and made into the slot's GPU format, at the slot's size,
            // in a worker: codecs.js encodePackImage)
            const r = s.enc === 'webp' ? await encodePackImage(bytes, { kind: map === 'col' ? 'col' : 'xy', size, format: target.name, basis: target.basis })
                : await transcodeKtx2(bytes, target.basis, { skipLevels: skip });
            if (s.enc === 'webp') { HD.packEncodes = (HD.packEncodes || 0) + 1; HD.packEncodeMs = (HD.packEncodeMs || 0) + (r.encodeMs || 0) + (r.decodeMs || 0); }
            HD.transcodeMs += performance.now() - t1;
            const n = r.levels.reduce((a, l) => a + l.data.byteLength, 0);
            HD.pendingBytes += n; HD.peakPendingBytes = Math.max(HD.peakPendingBytes, HD.pendingBytes);
            if (r.width !== size) { HD.pendingBytes -= n; throw new Error(`${s.id}_${map}: ${r.width} px, the slot is ${size}`); }
            queue.push({ s, map, levels: r.levels, bytes: n, tex: map === 'col' && s.hero >= 0 ? arrays.hero : tex, layer: map === 'col' && s.hero >= 0 ? s.hero : s.slot });
            // (the bytes in flight stay under the budget: wait for the uploads before the next fetch)
            while (HD.pendingBytes > B.heapMB * 1048576 && s.state === 'loading') await new Promise((ok) => setTimeout(ok, 50));
        }
    } catch (e) {
        console.warn(`HD texture ${s.id}: ${e.message}`);
        if (s.state === 'loading') { evictSet(s); s.state = 'failed'; }
    } finally { busy--; }
}

function tickTextures(city, cam) {
    const now = performance.now();
    if (now - lastNeedAt > 500) {
        lastNeedAt = now;
        track(cam);
        const want = computeNeed(city, cam);
        const wanted = new Set(want);
        for (const s of want) {
            if (s.state !== 'out' || busy >= 2) continue;
            // (round 22: a set the AI step made goes on the card only in a frame its governor allows: not while driving)
            if (s.ai && !aiMayLoad()) continue;
            // a free slot, or the least recently needed resident set that is not wanted now
            if (!freeSlots.length) {
                const victim = HD.sets.filter((x) => x.state === 'in' && !wanted.has(x)).sort((a, b) => a.used - b.used)[0];
                if (!victim) break;
                evictSet(victim);
            }
            s.slot = freeSlots.shift();
            if (HERO_USES.has(s.use) && freeHero.length && s.col >= 4096) s.hero = freeHero.shift();
            HD.loads++;
            loadSet(s);
        }
    }
    // one map to the card per frame
    const job = queue[0];
    // (round 26) not in a frame that is already late: when the time since the last frame is well over the usual (a hitch
    // from elsewhere), the upload waits a frame, so two costs never land in the same frame. It waits at most 6 frames in a row.
    const gap = now - lastFrameAt;
    lastFrameAt = now;
    if (gap > 0 && gap < 250) frameEma += (gap - frameEma) * 0.05;
    if (job && gap > Math.max(24, frameEma * 1.6) && heldFrames < 6) { heldFrames++; HD.heldUploads = (HD.heldUploads || 0) + 1; return; }
    heldFrames = 0;
    if (job) {
        // (a piece of it a frame: uploadLayer; the map counts once all of it is there)
        if (job.s.state === 'loading' && job.layer >= 0 && !uploadLayer(job.tex, job.layer, job.levels, job)) return;
        queue.shift();
        HD.pendingBytes -= job.bytes;
        if (job.s.state === 'loading' && job.layer >= 0) {
            job.s.maps++;
            if (job.s.maps >= job.s.want) {
                job.s.state = 'in';
                P.surf.info[job.s.layer].w = code(job.s);
                HD.resident = HD.sets.filter((x) => x.state === 'in').length;
            }
        }
        job.levels = null;
    }
}

// ---------------------------------------------------------------- models
const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap'];
const texBytes = (t) => { const im = t && t.image; return im ? (im.width || 0) * (im.height || 0) * 4 * 4 / 3 : 0; };
const modelUploads = [];
// world/pbr/props.js asks: the HD variants of a base model, the ones on the card now (ready) and all.
export function hdVariants(base) { return (P && P.hdVariants && P.hdVariants.get(base)) || null; }
// A chunk near the camera holds this base model: its variants are wanted.
export function hdWantVariants(base) {
    const list = hdVariants(base);
    if (!list) return;
    const now = performance.now();
    for (const m of list) { m.need = now; if (m.state === 'out' && HD.on) loadModel(m); }
}
let modelBusy = 0;
async function loadModel(m) {
    if (modelBusy >= 2) return;
    const live = HD.models.filter((x) => x.state !== 'out' && x.state !== 'failed');
    if (live.length >= HD.budget.models || HD.modelGpuBytes > HD.budget.modelMB * 1048576) {
        // the least recently needed variant on the card goes first
        const victim = live.filter((x) => x.state === 'in').sort((a, b) => a.need - b.need)[0];
        if (!victim || performance.now() - victim.need < 4000) return;
        evictModel(victim);
    }
    m.state = 'loading';
    modelBusy++;
    try {
        const t0 = performance.now();
        const bytes = await fetchBytes(`${HD.base}models/${m.id}.glb`);
        HD.fetchMs += performance.now() - t0;
        const out = {};
        await loadModelBytes({ id: m.id, objects: m.objects, lazy: true }, bytes, HD.tier, out);
        m.names = Object.keys(out);
        m.gpuBytes = 0;
        const seen = new Set();
        for (const name of m.names) for (const lod of out[name].lods) {
            m.gpuBytes += Object.values(lod.geometry.attributes).reduce((a, at) => a + at.array.byteLength, 0) + (lod.geometry.index ? lod.geometry.index.array.byteLength : 0);
            for (const mat of [].concat(lod.material)) for (const k of TEX_KEYS) if (mat && mat[k] && !seen.has(mat[k])) { seen.add(mat[k]); m.gpuBytes += texBytes(mat[k]); modelUploads.push(mat[k]); }
        }
        m.out = out;
        m.uploadsLeft = seen.size;
        HD.modelGpuBytes += m.gpuBytes;
        m.state = 'uploading';
        HD.modelLoads++;
        modelUploads.push({ done: m });
    } catch (e) {
        console.warn(`HD model ${m.id}: ${e.message}`);
        m.state = 'failed';
    } finally { modelBusy--; }
}
function evictModel(m) {
    if (!m.out) { m.state = 'out'; return; }
    m.state = 'evicting';           // (so that the re-split below no longer counts it)
    if (P.hdOnEvict) P.hdOnEvict(m);
    for (const name of m.names) {
        const model = m.out[name];
        delete P.models[name];
        for (const lod of model.lods) {
            lod.geometry.dispose();
            for (const mat of [].concat(lod.material)) { if (!mat) continue; for (const k of TEX_KEYS) if (mat[k]) mat[k].dispose(); mat.dispose(); }
        }
    }
    HD.modelGpuBytes -= m.gpuBytes;
    m.out = null; m.names = []; m.state = 'out'; m.gpuBytes = 0;
    HD.modelEvictions++;
    HD.modelsResident = HD.models.filter((x) => x.state === 'in').length;
}
function tickModels() {
    const job = modelUploads.shift();
    if (!job) return;
    if (job.done) {
        const m = job.done;
        if (m.state !== 'uploading') return;
        for (const name of m.names) P.models[name] = m.out[name];
        m.state = 'in';
        HD.modelsResident = HD.models.filter((x) => x.state === 'in').length;
        if (P.hdOnArrive) P.hdOnArrive(m);
        return;
    }
    if (job.isTexture) { try { R.initTexture(job); } catch (e) { /* on first use */ } HD.uploads++; }
}

// Every frame (world/pbr/hooks.js pbrUpdate).
export function hdTick(city, cam) {
    if (HD.override) cam = HD.override;
    if (!HD.on || !cam) return;
    const t0 = performance.now();
    frameNo++;
    city.hdCam = cam; HD.city = city;
    if (t0 - lastModelNeed > 2000 && P.hdNeedTick) { lastModelNeed = t0; P.hdNeedTick(cam); }
    tickTextures(city, cam);
    tickModels();
    HD.maxStepMs = Math.max(HD.maxStepMs, performance.now() - t0);
}

// Everything the budget allows, now (the tests: a frame takes seconds without a graphics chip).
export async function hdSettle(city, cam, ms = 60000) {
    const end = performance.now() + ms;
    lastNeedAt = 0; lastModelNeed = 0;
    HD.override = cam;
    try { return await settle(city, cam, end); } finally { HD.override = null; }
}
async function settle(city, cam, end) {
    while (performance.now() < end) {
        hdTick(city, cam);
        const loading = HD.sets.some((s) => s.state === 'loading') || HD.models.some((m) => m.state === 'loading' || m.state === 'uploading');
        if (!loading && !queue.length && !modelUploads.length && performance.now() - lastNeedAt > 50) {
            const want = computeNeed(city, cam);
            if (want.every((s) => s.state === 'in' || s.state === 'failed')) break;
            lastNeedAt = 0;
        }
        await new Promise((ok) => setTimeout(ok, 5));
    }
    return hdReport();
}
export function hdReport() {
    return {
        on: HD.on, reason: HD.reason, level: HD.level, format: HD.format, slots: HD.slots, size: HD.size, heroSlots: HD.heroSlots,
        slotGpuMB: +(HD.gpuBytes / 1048576).toFixed(1), resident: HD.resident, loads: HD.loads, evictions: HD.evictions, uploads: HD.uploads,
        uploadMB: +(HD.uploadBytes / 1048576).toFixed(1), models: HD.models.length, modelsResident: HD.modelsResident, modelLoads: HD.modelLoads,
        modelEvictions: HD.modelEvictions, modelGpuMB: +(HD.modelGpuBytes / 1048576).toFixed(1), pendingMB: +(HD.pendingBytes / 1048576).toFixed(1),
        peakPendingMB: +(HD.peakPendingBytes / 1048576).toFixed(1), maxStepMs: +HD.maxStepMs.toFixed(1), fetchMs: Math.round(HD.fetchMs), transcodeMs: Math.round(HD.transcodeMs),
        need: HD.lastNeed.slice(0, 12), budget: HD.budget,
        packEncodes: HD.packEncodes || 0, packEncodeMs: Math.round(HD.packEncodeMs || 0), heldUploads: HD.heldUploads || 0, maxUploadMs: +(HD.maxUploadMs || 0).toFixed(1),
    };
}
