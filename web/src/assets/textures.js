// Photographic textures from the embedded assets, at the size the device can afford.
//
// textureTier(settings) is the one number that decides it, 0 to 3:
//   0  weak devices: colour maps at 256 px, no normal, roughness or occlusion maps,
//      props without their extra maps
//   1  colour 512, normal and roughness maps 256
//   2  the default at "high": the most-seen surfaces (roads, pavements, brick, lawn)
//      at 1024, the rest at 512, normal maps 512
//   3  everything as stored: the most-seen surfaces at 2048, the rest and all normal
//      maps at 1024, sharper filtering at glancing angles
// It follows the quality preset (low, medium, high, ultra) unless settings.textureTier
// is set (0..3), which is the hook for automatic device detection.
//
// Every texture set (colour, normal map, occlusion + roughness, all WebP) becomes one
// layer of array textures: colour (sRGB; the most-seen sets in their own, larger
// array), normal x and y, and occlusion and roughness (two channels each). Images are
// shrunk to the tier's size while they are decoded, so a weak device never holds the
// big ones.

import * as THREE from 'three';
import { assetIndex, assetBlob, hasAsset } from './store.js';
import { buildSurfacesKtx2, buildSurfacesHybrid } from './surfaces_ktx2.js';
import { hasCodec } from './codecs.js';
import { texTierOf } from '../core/settings.js';
import { HDL } from './hdlook.js';

export const TEXTURE_TIERS = [
    { name: 'colour only, 256 (the most-seen surfaces, brick and the roads, at 512)', col: 256, hero: 512, nor: 0, ar: 0, aniso: 2, atlas: 256, model: 128, modelMaps: false },
    { name: '512', col: 512, hero: 512, nor: 256, ar: 256, aniso: 8, atlas: 512, model: 256, modelMaps: false },
    // (round 18: Low 2 and Medium 8 instead of 1 and 2: façades and the road at a glancing angle were a blur;
    // the extra taps cost little bandwidth at these texture sizes. Mini keeps its cap of 2: main.js)
    // (round 8: High and Ultra filter at glancing angles as sharply as the chip allows, up to 16; the road and
    // pavement seen along the street were a blur at 4)
    { name: '1024 and 512', col: 512, hero: 1024, nor: 512, ar: 256, aniso: 16, atlas: 512, model: 512, modelDiv: 2, modelMaps: true },
    { name: '2048 and 1024', col: 1024, hero: 2048, nor: 1024, ar: 512, aniso: 16, atlas: 1024, model: 1024, modelMaps: true },
];

export function textureTier(settings) {
    // (round 30: one rule with core/settings.js: a tier by hand or from the device, then Settings, Texture quality, then the level's;
    // Very low is Low's textures: it had no entry and so took the default, tier 2, 1024 px and normal maps, 350 MB of texture
    // memory for a picture drawn at 0.4 megapixels)
    // (round 31: with the HD pack's sharper sets installed, one tier up: assets/hdlook.js)
    return Math.min(3, texTierOf(settings) + (HDL.tierUp || 0));
}

// Bytes of texture memory made here (with mipmaps), for the frame counter and reports.
export const textureStats = { bytes: 0, count: 0 };
const account = (w, h, layers = 1, mips = true) => { textureStats.bytes += w * h * layers * 4 * (mips ? 4 / 3 : 1); textureStats.count++; };
export function noteTexture(w, h, layers = 1, mips = true) { account(w, h, layers, mips); }

let scratch = null;
function context(size) {
    if (!scratch) scratch = document.createElement('canvas');
    if (scratch.width !== size || scratch.height !== size) { scratch.width = size; scratch.height = size; }
    return scratch.getContext('2d', { willReadFrequently: true });
}

// A decoded picture at size x size (ImageBitmap where the browser has it).
export async function decodeImage(blob, size) {
    if (typeof createImageBitmap === 'function') {
        try {
            return await createImageBitmap(blob, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        } catch (e) {
            try { return await createImageBitmap(blob); } catch (e2) { /* fall through to <img> */ }
        }
    }
    const url = URL.createObjectURL(blob);
    try {
        const img = new Image();
        await new Promise((ok, fail) => { img.onload = ok; img.onerror = () => fail(new Error('image could not be decoded')); img.src = url; });
        return img;
    } finally {
        URL.revokeObjectURL(url);
    }
}

// RGBA bytes of an embedded image at size x size (a fresh copy).
export async function assetPixels(name, size) {
    const img = await decodeImage(assetBlob(name), size);
    const ctx = context(size);
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(img, 0, 0, size, size);
    if (img.close) img.close();
    return ctx.getImageData(0, 0, size, size).data;
}

function arrayTexture(data, size, layers, srgb, aniso, channels = 4) {
    const tex = new THREE.DataArrayTexture(data, size, size, layers);
    tex.format = channels === 2 ? THREE.RGFormat : THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
    // once it is on the graphics card the copy in memory is not needed (hundreds of MB at the top tier)
    tex.onUpdate = () => { tex.image.data = null; };
    textureStats.bytes += size * size * layers * channels * 4 / 3; textureStats.count++;
    return tex;
}

// All texture sets as array textures. Returns
//   { hero, col, nor, ar, heroCount, sets, L: { use: layer }, info: [Vector4(tile, roughness, average luminance, 0)] }
// The sets stored largest (the most-seen surfaces) come first and have their own
// colour array (hero); layer numbers run through both. nor and ar are null at tier 0.
// step() is called once per image read, for the loading bar.
export async function buildSurfaces(tier, renderer, step) {
    const ix = assetIndex();
    const T = TEXTURE_TIERS[tier];
    // a build with KTX2 texture sets: compressed on the graphics card (assets/surfaces_ktx2.js)
    if (ix.textures.every((s) => s.ktx2) && hasCodec('basis')) return buildSurfacesKtx2(ix, T, renderer, step, textureStats);
    // the full build (round 10): KTX2 colour, WebP normal and occlusion + roughness packed to BC5
    if (ix.textures.every((s) => s.ktx2col)) {
        if (!hasCodec('basis')) throw new Error('this build has KTX2 colour maps but no Basis transcoder');
        return buildSurfacesHybrid(ix, T, renderer, step, textureStats, assetPixels);
    }
    const big = Math.max(...ix.textures.map((s) => s.res));
    const sets = [...ix.textures.filter((s) => s.res === big), ...ix.textures.filter((s) => s.res !== big)];
    const heroCount = ix.textures.filter((s) => s.res === big).length;
    const hsize = Math.min(T.hero, big), size = Math.min(T.col, Math.max(...sets.slice(heroCount).map((s) => s.res), 256));
    const nsize = T.nor ? Math.min(T.nor, Math.max(...sets.map((s) => s.nor))) : 0;
    const asize = T.ar ? Math.min(T.ar, Math.max(...sets.map((s) => s.ar))) : 0;
    const aniso = Math.min(T.aniso, renderer.capabilities.getMaxAnisotropy());
    const hero = new Uint8Array(hsize * hsize * 4 * heroCount);
    const col = new Uint8Array(size * size * 4 * Math.max(1, sets.length - heroCount));
    const nor = nsize ? new Uint8Array(nsize * nsize * 2 * sets.length) : null;
    const ar = asize ? new Uint8Array(asize * asize * 2 * sets.length) : null;
    const L = {}, info = [];
    for (let l = 0; l < sets.length; l++) {
        const s = sets[l];
        L[s.use] = l;
        if (l < heroCount) hero.set(await assetPixels(`${s.id}_col.webp`, hsize), l * hsize * hsize * 4);
        else col.set(await assetPixels(`${s.id}_col.webp`, size), (l - heroCount) * size * size * 4);
        if (step) step();
        if (nor) {
            const px = await assetPixels(`${s.id}_nor.webp`, nsize), o = l * nsize * nsize * 2;
            for (let i = 0, k = 0; i < px.length; i += 4, k += 2) { nor[o + k] = px[i]; nor[o + k + 1] = px[i + 1]; }
            if (step) step();
        }
        if (ar) {
            const px = await assetPixels(`${s.id}_ar.webp`, asize), o = l * asize * asize * 2;
            for (let i = 0, k = 0; i < px.length; i += 4, k += 2) { ar[o + k] = px[i]; ar[o + k + 1] = px[i + 1]; }
            if (step) step();
        }
        const lum = 0.3 * s.avg[0] + 0.59 * s.avg[1] + 0.11 * s.avg[2];
        // the game works in linear light: the average as the shader will see it
        info.push(new THREE.Vector4(s.tile, s.rough, Math.pow(lum, 2.2), 0));
    }
    return {
        sets, size, L, info, heroCount,
        hero: arrayTexture(hero, hsize, heroCount, true, aniso),
        col: arrayTexture(col, size, Math.max(1, sets.length - heroCount), true, aniso),
        nor: nor ? arrayTexture(nor, nsize, sets.length, false, aniso, 2) : null,
        ar: ar ? arrayTexture(ar, asize, sets.length, false, Math.min(aniso, 2), 2) : null,
    };
}
export function surfaceImageCount(tier) {
    const T = TEXTURE_TIERS[tier];
    return assetIndex().textures.length * (1 + (T.nor ? 1 : 0) + (T.ar ? 1 : 0));     // (the same count for KTX2 sets)
}

// A cut-out sheet (by its `use`) as RGBA bytes with straight alpha, or null.
export async function atlasPixels(use, size) {
    const ix = assetIndex();
    const a = ix && ix.atlases.find((x) => x.use === use);
    if (!a || !hasAsset(`${a.id}.webp`)) return null;
    return new Uint8Array(await assetPixels(`${a.id}.webp`, Math.min(size, a.res)));
}
// PERF r12 (memory): once a texture is on the graphics card the page's own copy of its picture is not needed
// (an ImageBitmap, a canvas, an array of bytes: often as large again as the texture, and on a machine where the
// graphics memory is the main memory, as with a software renderer or an integrated chip, all of it counts).
// After the first upload the copy is closed or emptied and dropped. A later re-upload of the same texture (it
// is not asked for by the game) would find no picture: three.js then warns and keeps what the card has.
export const releaseStats = { textures: 0, bytes: 0 };
export function releaseOnUpload(tex) {
    if (!tex || tex.userData.keepImage) return tex;
    const prev = tex.onUpdate;
    tex.onUpdate = function (t) {
        if (prev) prev.call(this, t);
        tex.onUpdate = prev || null;
        const im = tex.image;
        if (!im) return;
        const w = im.width || 0, h = im.height || 0;
        try {
            if (typeof im.close === 'function') im.close();                         // ImageBitmap
            else if (im.getContext) { im.width = 1; im.height = 1; }                 // a canvas: its backing store goes
            else if (im.data) im.data = null;                                        // a DataTexture's bytes
        } catch (e) { /* leave it */ }
        if (!im.data) tex.source.data = null;
        releaseStats.textures++; releaseStats.bytes += w * h * 4;
    };
    return tex;
}

export function pixelTexture(data, w, h, opts = {}) {
    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    tex.generateMipmaps = opts.mips !== false;
    tex.minFilter = opts.mips !== false ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = opts.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.anisotropy = opts.aniso || 1;
    tex.flipY = false;
    tex.needsUpdate = true;
    account(w, h, 1, opts.mips !== false);
    if (!opts.keep) tex.onUpdate = () => { tex.image.data = null; };      // (PERF r12: the bytes go once the card has them)
    return tex;
}

// Tiling noise: r and g are two independent slow fields (several octaves), b is fine
// grain, a is a third slow field. Used for the variation that hides repetition.
export function makeNoiseTexture(size = 256) {
    const data = new Uint8Array(size * size * 4);
    let seed = 20240917;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const field = (octaves, base) => {
        const out = new Float32Array(size * size);
        let amp = 1, norm = 0;
        for (let o = 0; o < octaves; o++) {
            const n = base << o;
            const lattice = new Float32Array(n * n);
            for (let i = 0; i < lattice.length; i++) lattice[i] = rnd();
            for (let y = 0; y < size; y++) {
                const fy = (y / size) * n, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
                for (let x = 0; x < size; x++) {
                    const fx = (x / size) * n, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
                    const a = lattice[(y0 % n) * n + (x0 % n)], b = lattice[(y0 % n) * n + ((x0 + 1) % n)];
                    const c = lattice[((y0 + 1) % n) * n + (x0 % n)], d = lattice[((y0 + 1) % n) * n + ((x0 + 1) % n)];
                    out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
                }
            }
            norm += amp; amp *= 0.5;
        }
        let mn = 1e9, mx = -1e9;
        for (let i = 0; i < out.length; i++) { out[i] /= norm; if (out[i] < mn) mn = out[i]; if (out[i] > mx) mx = out[i]; }
        for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn);
        return out;
    };
    const r = field(5, 4), g = field(5, 4), a = field(4, 6);
    for (let i = 0; i < size * size; i++) {
        data[i * 4] = r[i] * 255; data[i * 4 + 1] = g[i] * 255; data[i * 4 + 2] = rnd() * 255; data[i * 4 + 3] = a[i] * 255;
    }
    return pixelTexture(data, size, size, { linear: true, repeat: true, aniso: 2 });
}
