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
