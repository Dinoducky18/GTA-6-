// The hub of the photographic look. loadPbr() reads the embedded assets once, before
// the island is built; after that PBR.ready is true and the world code swaps its
// painted materials for the ones in this folder (one small hook each). In a lite build
// (no assets) PBR.ready stays false and everything draws as it always did.

import { hasAssets, releaseAssets, assetIndex } from '../../assets/store.js';
import * as THREE from 'three';
import { textureTier, TEXTURE_TIERS, buildSurfaces, surfaceImageCount, atlasPixels, makeNoiseTexture, textureStats, decodeImage, noteTexture } from '../../assets/textures.js';
import { assetBlob, hasAsset } from '../../assets/store.js';
import { loadModels, loadModelBytes } from '../../assets/models.js';
import { pixelTexture, assetPixels } from '../../assets/textures.js';
import { streamInit } from './stream.js';
import { buildZones } from './zones.js';
import { detailData } from './detail.js';
import { isStreamedBuild, prefetchAssets } from '../../assets/store.js';
import { hdInit, hdWantOrder } from '../../assets/hdstream.js';
import { AI, aiPlan, aiPlanDone, aiStart } from '../../assets/aiupscale/index.js';
import { aiIndicator } from '../../assets/aiupscale/ui.js';
import { lookApply, LP } from '../../assets/lookpack.js';
import { procApply, PT } from '../../assets/proctex.js';
import { hdLookApply, hdLookModels, HDL } from '../../assets/hdlook.js';
import { MINI_SURF_ON } from '../../core/mini26.js';
import { MINI } from '../../core/edition.js';

export const PBR = { ready: false, tier: -1, surf: null, noise: null, atlas: {}, models: {}, zones: null, stats: textureStats };

const frame = () => new Promise((r) => setTimeout(r, 0));

// progress(fraction, text). Resolves to PBR (ready or not).
// One embedded file that cannot be read or decoded does not end the start: what was
// unpacked is dropped, PBR.ready stays false and the island is built with the painted
// look, as in a lite build.
export async function loadPbr(renderer, settings, progress) {
    // (round 24: the Look pack, if one was read at this start, is laid over the page's assets first; nothing without one)
    { const tier = textureTier(settings); lookApply(tier, TEXTURE_TIERS[tier]); }
    // (round 31: the HD pack's pictures, if the pack is installed: sharper surface sets and sky; in Mini only with its
    // Modern look's surfaces on, as photographs in place of the painted ones; nothing without the pack)
    if (!MINI || MINI_SURF_ON) await hdLookApply();
    // (round 26: the Mini edition's Modern look with Surface detail on (core/mini26.js) and no Look pack: texture sets painted in
    // the browser, kept in IndexedDB)
    if (MINI_SURF_ON && !LP.on && !hasAssets()) { const tier = textureTier(settings); await procApply(TEXTURE_TIERS[tier], (f) => progress(f * 0.5, PT.cached ? 'Reading the painted textures' : 'Painting the textures (first start only)')); }
    if (!hasAssets()) return PBR;
    try {
        return await readPbr(renderer, settings, progress);
    } catch (e) {
        console.warn('Neon Harbor: the embedded textures and models could not be read, so the painted look is used instead.', e);
        for (const t of [PBR.noise, PBR.pano, PBR.detail, ...Object.values(PBR.surf || {})]) if (t && t.isTexture) t.dispose();
        if (PBR.nd) PBR.nd.tex.dispose();
        PBR.detail = null; PBR.nd = null; PBR.stream = null;
        PBR.surf = null; PBR.noise = null; PBR.pano = null; PBR.atlas = {}; PBR.models = {}; PBR.tier = -1; PBR.ready = false;
        textureStats.bytes = 0; textureStats.count = 0;
        releaseAssets();
        return PBR;
    }
}
async function readPbr(renderer, settings, progress) {
    if (!hasAssets()) return PBR;
    const ix = assetIndex();
    const tier = textureTier(settings);
    const T = TEXTURE_TIERS[tier];
    const total = surfaceImageCount(tier) + ix.atlases.length + ix.models.length;
    let done = 0, last = 0;
    const step = async (text) => {
        done++;
        const now = performance.now();
        if (now - last > 60) { last = now; progress(done / total, text); await frame(); }
    };
    PBR.tier = tier; PBR.T = T;
    // HD edition: the files are next to the game, not in it: read the ones this tier needs first
    // (the props read after the start are fetched when their turn comes)
    if (isStreamedBuild()) {
        const lazy = new Set(ix.models.filter((m) => m.lazy).map((m) => `${m.id}.glb`));
        const need = ix.files.map((f) => f.name).filter((n) => !lazy.has(n) && !(!T.nor && /_nor\./.test(n)) && !(!T.ar && /_ar\./.test(n)) && !(tier === 0 && ix.panorama && n.startsWith(ix.panorama)));
        const t0 = performance.now();
        let lastP = 0;
        await prefetchAssets(need, (f) => { const now = performance.now(); if (now - lastP > 100) { lastP = now; progress(f * 0.3, 'Reading the textures'); } });
        PBR.prefetchMs = Math.round(performance.now() - t0);
    }
    // (round 20: AI texture enhancement: what to make, the cache, copies of the sources as they are read)
    try { await aiPlan(settings); } catch (e) { AI.on = false; AI.reason = `could not start: ${e.message || e}`; console.warn('AI textures:', e); }
    PBR.surf = await buildSurfaces(tier, renderer, () => step('Unpacking the textures'));
    PBR.noise = makeNoiseTexture(256);
    for (const a of ix.atlases) {
        const px = await atlasPixels(a.use, T.atlas);
        if (px) {
            const size = Math.round(Math.sqrt(px.length / 4));
            // colour under the clear parts, so that filtering never pulls black in
            let r = 0, g = 0, b = 0, n = 0;
            for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
            if (n) { r /= n; g /= n; b /= n; }
            for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 6) { px[i] = r; px[i + 1] = g; px[i + 2] = b; }
            PBR.atlas[a.use] = { data: px, size };
        }
        await step('Unpacking the textures');
    }
    if (ix.panorama && hasAsset(`${ix.panorama}.webp`) && tier > 0) {
        const w = tier >= 2 ? (HDL.sky ? Math.min(HDL.sky, 4096) : 1024) : HDL.sky ? 1024 : 512;      // (round 31: the HD pack's sky at its own size)
        const img = await decodeImage(assetBlob(`${ix.panorama}.webp`), w);
        const c = document.createElement('canvas');
        c.width = w; c.height = w / 2;
        c.getContext('2d').drawImage(img, 0, 0, w, w / 2);
        if (img.close) img.close();
        PBR.pano = new THREE.CanvasTexture(c);
        PBR.pano.colorSpace = THREE.SRGBColorSpace;
        PBR.pano.wrapS = THREE.RepeatWrapping;
        noteTexture(w, w / 2);
    }
    PBR.models = await loadModels(tier, () => step('Unpacking the props and trees'));
    // (round 31: the HD pack's furniture, drawn in place of the box-built pieces in the insides: assets/hdlook.js)
    if (HDL.models) await hdLookModels(PBR.models, (m, bytes, out) => loadModelBytes(m, bytes, tier, out));
    // the detail masks (round 10: leaks, grime, cracks; red, green, blue), sampled near the camera
    if (ix.detail && hasAsset(`${ix.detail.id}.webp`)) {
        const sz = Math.min(ix.detail.res, tier >= 2 ? 1024 : 512);
        PBR.detail = pixelTexture(new Uint8Array(await assetPixels(`${ix.detail.id}.webp`, sz)), sz, sz, { linear: true, repeat: true, aniso: 4 });
    }
    // (Direct3D's limit of 16 textures a material: the noise, the detail masks and the near detail's normals as ONE array)
    if (PBR.detail) { PBR.nd = makeNd(PBR.noise, PBR.detail); if (PBR.nd) PBR.detail.image.data = null; }      // (the masks' own copy is not read by any material then)
    // the props of round 10 come after the start (world/pbr/stream.js): their blocks stay in the page until then
    streamInit(PBR);
    releaseAssets(new Set(ix.models.filter((m) => m.lazy).map((m) => `${m.id}.glb`)));
    aiPlanDone();
    PBR.ready = true;
    // HD edition: the HD pack streams in from here on (src/assets/hdstream.js), by distance and need
    // (round 20: also the full edition when it has AI textures: their slots)
    if (typeof window !== 'undefined' && (window.__NH_EDITION === 'hd' || AI.on)) { try { hdInit(PBR, renderer, settings); } catch (e) { console.warn('HD pack not started:', e); } }
    // the AI work itself starts once the title screen is up (the start's own work comes first)
    if (AI.on) { aiIndicator(); aiWhenTitle(() => aiStart(hdWantOrder)); }
    if (typeof window !== 'undefined') window.__NH_PBR = PBR;   // for the automated tests, like window.__NH
    progress(1, 'Unpacking done');
    return PBR;
}

// The noise (256 px, tiling), the detail masks (512 or 1024 px, tiling) and the four layers of near-detail normals
// (128 px, tiling) as the layers of one array of the masks' size: the smaller ones are laid out as whole tiles, so
// that a read at a scaled coordinate gives exactly the texels it gave before, at every mip level (the tile counts
// are powers of two). world/pbr/inject.js SURF_GLSL reads it (NH_ND). Returns { tex, k: Vector2(noise's share of the
// width, the detail normals' share) }, or null when the pixels are not to hand.
function makeNd(noise, detail) {
    const nd = noise && noise.image && noise.image.data, dd = detail && detail.image && detail.image.data;
    if (!nd || !dd) return null;
    const S = detail.image.width, NS = noise.image.width, D = detailData(128), DS = D.N;
    if (detail.image.height !== S || S % NS !== 0 || S % DS !== 0) return null;
    const layers = 2 + D.layers, row = S * 4, data = new Uint8Array(S * S * 4 * layers);
    // a tile of side T (its pixels at src, from byte s0) repeated over layer l
    const tile = (l, src, s0, T) => {
        const o = l * S * S * 4;
        for (let y = 0; y < T; y++) {
            const line = src.subarray(s0 + y * T * 4, s0 + (y + 1) * T * 4);
            for (let x = 0; x < S; x += T) data.set(line, o + y * row + x * 4);
        }
        for (let y = T; y < S; y += T) data.copyWithin(o + y * row, o, o + T * row);
    };
    tile(0, nd, 0, NS);
    data.set(dd.subarray(0, S * S * 4), S * S * 4);
    for (let l = 0; l < D.layers; l++) tile(2 + l, D.data, l * DS * DS * 4, DS);
    const tex = new THREE.DataArrayTexture(data, S, S, layers);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true; tex.anisotropy = 4;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    tex.onUpdate = () => { tex.image.data = null; };      // (the bytes go once the card has them)
    noteTexture(S, S, layers);
    return { tex, k: new THREE.Vector2(NS / S, DS / S) };
}

function aiWhenTitle(fn) {
    const t = setInterval(() => {
        const st = typeof window !== 'undefined' && window.__NH && window.__NH.state;
        if (st && st !== 'loading' && st !== 'boot') { clearInterval(t); fn(); }
    }, 500);
}

// Called once the island's content exists: the zone map the materials and the
// scatter rules read.
export function pbrForWorld(content) {
    if (!PBR.ready) return null;
    if (!PBR.zones || PBR.zonesFor !== content) { PBR.zones = buildZones(content); PBR.zonesFor = content; }
    return PBR;
}
