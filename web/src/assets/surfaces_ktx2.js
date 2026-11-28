// The texture sets from KTX2 files (a build made with web/tools/make_ktx2.mjs): the same
// four array textures as assets/textures.js builds from WebP, but each layer goes to the
// graphics card in a compressed format (BC7, ASTC, BC3, ETC2: one byte a pixel instead of
// four; normals and occlusion + roughness in BC5 where there is one) with the mip levels
// from the file. A weaker texture tier simply starts at a smaller mip level, so the
// large levels are never decoded.

import * as THREE from 'three';
import { assetBytes } from './store.js';
import { loadKtx2Array } from './ktx2.js';
import { closeCodecs } from './codecs.js';
import { bc5Levels } from './bc5.js';

// ix: the asset index; T: the texture tier (TEXTURE_TIERS[..]); stats: textureStats.
export async function buildSurfacesKtx2(ix, T, renderer, step, stats) {
    const K = ix.ktx2 || { col: 1024, nor: 1024, ar: 512 };
    const big = Math.max(...ix.textures.map((s) => s.res));
    const sets = [...ix.textures.filter((s) => s.res === big), ...ix.textures.filter((s) => s.res !== big)];
    const heroCount = ix.textures.filter((s) => s.res === big).length;
    const aniso = Math.min(T.aniso, renderer.capabilities.getMaxAnisotropy());
    const skip = (stored, want) => Math.max(0, Math.round(Math.log2(stored / Math.min(stored, want))));
    const load = async (list, suffix, stored, want, twoChannel, an) => {
        const tex = await loadKtx2Array(list.map((s) => assetBytes(`${s.id}_${suffix}.ktx2`)), renderer, { skipLevels: skip(stored, want), twoChannel, anisotropy: an, step });
        if (stats) { stats.bytes += tex.userData.ktx2.bytes; stats.count++; }
        return tex;
    };
    const hero = await load(sets.slice(0, heroCount), 'col', big, T.hero, false, aniso);
    const rest = sets.slice(heroCount);
    const col = rest.length ? await load(rest, 'col', K.col, T.col, false, aniso) : hero;
    const nor = T.nor ? await load(sets, 'nor', K.nor, T.nor, true, aniso) : null;
    const ar = T.ar ? await load(sets, 'ar', K.ar, T.ar, true, Math.min(aniso, 2)) : null;
    closeCodecs();      // the transcoder is not needed again
    const L = {}, info = [];
    sets.forEach((s, l) => {
        L[s.use] = l;
        const lum = 0.3 * s.avg[0] + 0.59 * s.avg[1] + 0.11 * s.avg[2];
        info.push(new THREE.Vector4(s.tile, s.rough, Math.pow(lum, 2.2), 0));
    });
    // where the two channels of normals and occlusion + roughness are: 'rg' (BC5) or 'ra'
    const channels = nor ? nor.userData.ktx2.channels : 'rg';
    return { sets, size: col.image.width, L, info, heroCount, hero, col, nor, ar, channels, format: hero.userData.ktx2.format };
}

// Round 10, the full build: the colour of every set is KTX2 (compressed on the card as
// above), the normal maps and occlusion + roughness are WebP (small to carry) and are
// packed here to BC5 when the chip has it (src/assets/bc5.js: one byte a pixel instead of
// two, all mip levels made here), else kept as RG8 as before. The same arrays and layer
// numbers as the other two ways, so no material notices which one made them.
export async function buildSurfacesHybrid(ix, T, renderer, step, stats, assetPixels) {
    const K = ix.ktx2col || { hero: 2048, col: 1024 };
    const big = Math.max(...ix.textures.map((s) => s.res));
    const sets = [...ix.textures.filter((s) => s.res === big), ...ix.textures.filter((s) => s.res !== big)];
    const heroCount = ix.textures.filter((s) => s.res === big).length;
    const aniso = Math.min(T.aniso, renderer.capabilities.getMaxAnisotropy());
    const skip = (stored, want) => Math.max(0, Math.round(Math.log2(stored / Math.min(stored, want))));
    const colour = async (list, stored, want) => {
        const tex = await loadKtx2Array(list.map((s) => assetBytes(`${s.id}_col.ktx2`)), renderer, { skipLevels: skip(stored, want), anisotropy: aniso, step });
        if (stats) { stats.bytes += tex.userData.ktx2.bytes; stats.count++; }
        // (the copy in memory goes once the card has it)
        tex.onUpdate = () => { if (tex.isCompressedArrayTexture) tex.mipmaps = []; else if (tex.image) tex.image.data = null; };
        return tex;
    };
    const hero = await colour(sets.slice(0, heroCount), K.hero, T.hero);
    const rest = sets.slice(heroCount);
    const col = rest.length ? await colour(rest, K.col, T.col) : hero;
    const rgtc = renderer.extensions.has('EXT_texture_compression_rgtc');
    const twoChannel = async (suffix, size, an) => {
        if (!size) return null;
        const n = sets.length, levels = [];
        let raw = null;
        for (let l = 0; l < n; l++) {
            const px = await assetPixels(`${sets[l].id}_${suffix}.webp`, size);
            const rg = new Uint8Array(size * size * 2);
            for (let i = 0, k = 0; i < px.length; i += 4, k += 2) { rg[k] = px[i]; rg[k + 1] = px[i + 1]; }
            if (rgtc) {
                const mips = bc5Levels(rg, size);
                if (!levels.length) for (const m of mips) levels.push({ data: new Uint8Array(m.data.length * n), width: m.width, height: m.height });
                mips.forEach((m, i) => levels[i].data.set(m.data, l * m.data.length));
            } else {
                if (!raw) raw = new Uint8Array(size * size * 2 * n);
                raw.set(rg, l * size * size * 2);
            }
            if (step) step();
        }
        let tex;
        if (rgtc) {
            tex = new THREE.CompressedArrayTexture(levels, size, size, n, THREE.RED_GREEN_RGTC2_Format, THREE.UnsignedByteType);
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.generateMipmaps = false;
            tex.userData.ktx2 = { format: 'BC5', channels: 'rg', bytes: levels.reduce((a, m) => a + m.data.byteLength, 0) };
        } else {
            tex = new THREE.DataArrayTexture(raw, size, size, n);
            tex.format = THREE.RGFormat;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.generateMipmaps = true;
            tex.userData.ktx2 = { format: 'RG8', channels: 'rg', bytes: size * size * 2 * n * 4 / 3 };
        }
        tex.type = THREE.UnsignedByteType;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = THREE.NoColorSpace;
        tex.anisotropy = an;
        tex.flipY = false;
        tex.needsUpdate = true;
        // the copy in memory goes once the card has it
        tex.onUpdate = () => { if (tex.isCompressedArrayTexture) tex.mipmaps = []; else tex.image.data = null; };
        if (stats) { stats.bytes += tex.userData.ktx2.bytes; stats.count++; }
        return tex;
    };
    const nsize = T.nor ? Math.min(T.nor, Math.max(...sets.map((s) => s.nor))) : 0;
    const asize = T.ar ? Math.min(T.ar, Math.max(...sets.map((s) => s.ar))) : 0;
    const nor = await twoChannel('nor', nsize, aniso);
    const ar = await twoChannel('ar', asize, Math.min(aniso, 2));
    closeCodecs();
    const L = {}, info = [];
    sets.forEach((s, l) => {
        L[s.use] = l;
        const lum = 0.3 * s.avg[0] + 0.59 * s.avg[1] + 0.11 * s.avg[2];
        info.push(new THREE.Vector4(s.tile, s.rough, Math.pow(lum, 2.2), 0));
    });
    return { sets, size: col.image.width, L, info, heroCount, hero, col, nor, ar, channels: 'rg', format: `${hero.userData.ktx2.format} + ${nor ? nor.userData.ktx2.format : '-'}` };
}
