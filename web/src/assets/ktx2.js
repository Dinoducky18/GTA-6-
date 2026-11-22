// KTX2 textures: the project's own reader of the container, the choice of the format the
// graphics chip can sample, and the upload of compressed mip levels.
//
//   parseKtx2(bytes)        the container: size, levels, layers, the data format
//                           descriptor (which says whether the payload is Basis
//                           Universal ETC1S or UASTC), supercompression, key/value pairs
//   gpuFormats(renderer)    what this device can sample: BC7, ASTC, S3TC, RGTC, ETC2
//   pickTarget(caps, o)     the format to transcode to: BC7, else ASTC 4x4, else BC3 (BC1
//                           for opaque colour), else ETC2, else plain RGBA8;
//                           two-channel data (normals, occlusion + roughness) goes to BC5
//                           where there is RGTC
//   loadKtx2(bytes, renderer, o)          -> THREE.CompressedTexture (or DataTexture for RGBA8)
//   loadKtx2Array(list, renderer, o)      -> one THREE.CompressedArrayTexture, a layer per file
//
// Basis Universal payloads are transcoded by the official transcoder in a worker
// (assets/codecs.js); this file never decodes Basis itself. A KTX2 file that already
// holds a GPU format (BC7, BC3, BC1, ETC2, ASTC 4x4, RGBA8) is uploaded as it is, if the
// device can sample it; Zstandard-supercompressed raw levels are not supported.

import * as THREE from 'three';
import { transcodeKtx2, hasCodec } from './codecs.js';

const MAGIC = [0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A];
const KHR_DF_MODEL_ETC1S = 163, KHR_DF_MODEL_UASTC = 166, KHR_DF_TRANSFER_SRGB = 2;

export function parseKtx2(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u8.byteLength < 80) throw new Error('KTX2: the file is too short');
    for (let i = 0; i < 12; i++) if (u8[i] !== MAGIC[i]) throw new Error('KTX2: not a KTX 2.0 file');
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const u32 = (o) => dv.getUint32(o, true);
    const u64 = (o) => dv.getUint32(o, true) + dv.getUint32(o + 4, true) * 4294967296;
    const out = {
        vkFormat: u32(12), typeSize: u32(16), width: u32(20), height: Math.max(1, u32(24)), depth: u32(28),
        layers: u32(32), faces: u32(36), levelCount: Math.max(1, u32(40)), supercompression: u32(44),
        levels: [], dfd: null, keyValues: {}, basis: null, srgb: false, alpha: false,
    };
    const dfdOffset = u32(48), dfdLength = u32(52), kvdOffset = u32(56), kvdLength = u32(60);
    for (let i = 0, o = 80; i < out.levelCount; i++, o += 24) {
        if (o + 24 > u8.byteLength) throw new Error('KTX2: the level index is cut short');
        const level = { offset: u64(o), length: u64(o + 8), uncompressedLength: u64(o + 16) };
        if (level.offset + level.length > u8.byteLength) throw new Error('KTX2: a level lies outside the file');
        out.levels.push(level);
    }
    if (dfdLength >= 28 && dfdOffset + dfdLength <= u8.byteLength) {
        const o = dfdOffset + 4;        // after the total size
        const blockSize = dv.getUint16(o + 6, true);
        const dfd = {
            vendorId: u32(o) & 0x1ffff, descriptorType: u32(o) >>> 17, version: dv.getUint16(o + 4, true),
            colorModel: u8[o + 8], colorPrimaries: u8[o + 9], transferFunction: u8[o + 10], flags: u8[o + 11],
            texelBlock: [u8[o + 12] + 1, u8[o + 13] + 1, u8[o + 14] + 1, u8[o + 15] + 1], samples: [],
        };
        for (let s = o + 24; s + 16 <= o + blockSize; s += 16) dfd.samples.push({ bitOffset: dv.getUint16(s, true), bitLength: u8[s + 2] + 1, channelType: u8[s + 3] & 0x0f, qualifiers: u8[s + 3] >> 4 });
        out.dfd = dfd;
        out.basis = dfd.colorModel === KHR_DF_MODEL_ETC1S ? 'etc1s' : dfd.colorModel === KHR_DF_MODEL_UASTC ? 'uastc' : null;
        out.srgb = dfd.transferFunction === KHR_DF_TRANSFER_SRGB;
        // ETC1S: a second sample (channel 15) is alpha; UASTC: channel type 3 is RGBA
        out.alpha = out.basis === 'etc1s' ? dfd.samples.length > 1 : out.basis === 'uastc' ? (dfd.samples[0] && dfd.samples[0].channelType === 3) : false;
    }
    // key/value pairs: length, then "key\0value", padded to four bytes
    const td = new TextDecoder();
    for (let o = kvdOffset, end = Math.min(u8.byteLength, kvdOffset + kvdLength); o + 4 <= end;) {
        const len = u32(o);
        if (len === 0 || o + 4 + len > end) break;
        const kv = u8.subarray(o + 4, o + 4 + len), z = kv.indexOf(0);
        if (z > 0) out.keyValues[td.decode(kv.subarray(0, z))] = kv.subarray(z + 1);
        o += 4 + Math.ceil(len / 4) * 4;
    }
    return out;
}

export function gpuFormats(renderer) {
    const x = renderer.extensions;
    return {
        bc7: x.has('EXT_texture_compression_bptc'), astc: x.has('WEBGL_compressed_texture_astc'),
        s3tc: x.has('WEBGL_compressed_texture_s3tc'), s3tcSrgb: x.has('WEBGL_compressed_texture_s3tc_srgb'),
        rgtc: x.has('EXT_texture_compression_rgtc'), etc2: x.has('WEBGL_compressed_texture_etc'),
    };
}

// Basis transcoder formats (basist::transcoder_texture_format)
const TF = { ETC2_RGBA: 1, BC1: 2, BC3: 3, BC5: 5, BC7: 6, ASTC: 10, RGBA32: 13 };

// o: { srgb, alpha, twoChannel }. Returns { name, basis (transcoder format), format (three.js), bytesPerPixel, channels }
// channels: where the first and second channel of two-channel data end up ('rg' or 'ra').
export function pickTarget(caps, o = {}) {
    if (o.twoChannel && caps.rgtc) return { name: 'BC5', basis: TF.BC5, format: THREE.RED_GREEN_RGTC2_Format, bytesPerPixel: 1, channels: 'rg' };
    if (caps.bc7) return { name: 'BC7', basis: TF.BC7, format: THREE.RGBA_BPTC_Format, bytesPerPixel: 1, channels: 'ra' };
    if (caps.astc) return { name: 'ASTC 4x4', basis: TF.ASTC, format: THREE.RGBA_ASTC_4x4_Format, bytesPerPixel: 1, channels: 'ra' };
    if (caps.s3tc && (!o.srgb || caps.s3tcSrgb)) {
        if (!o.alpha && !o.twoChannel) return { name: 'BC1', basis: TF.BC1, format: THREE.RGB_S3TC_DXT1_Format, bytesPerPixel: 0.5, channels: 'ra' };
        return { name: 'BC3', basis: TF.BC3, format: THREE.RGBA_S3TC_DXT5_Format, bytesPerPixel: 1, channels: 'ra' };
    }
    if (caps.etc2) return { name: 'ETC2', basis: TF.ETC2_RGBA, format: THREE.RGBA_ETC2_EAC_Format, bytesPerPixel: 1, channels: 'ra' };
    return { name: 'RGBA8', basis: TF.RGBA32, format: THREE.RGBAFormat, bytesPerPixel: 4, channels: 'ra' };
}

// KTX2 files that already hold a GPU format: vkFormat -> [three.js format, sRGB, needs]
const VK = {
    37: [THREE.RGBAFormat, false, null], 43: [THREE.RGBAFormat, true, null],
    131: [THREE.RGB_S3TC_DXT1_Format, false, 's3tc'], 132: [THREE.RGB_S3TC_DXT1_Format, true, 's3tcSrgb'],
    137: [THREE.RGBA_S3TC_DXT5_Format, false, 's3tc'], 138: [THREE.RGBA_S3TC_DXT5_Format, true, 's3tcSrgb'],
    145: [THREE.RGBA_BPTC_Format, false, 'bc7'], 146: [THREE.RGBA_BPTC_Format, true, 'bc7'],
    151: [THREE.RGBA_ETC2_EAC_Format, false, 'etc2'], 152: [THREE.RGBA_ETC2_EAC_Format, true, 'etc2'],
    157: [THREE.RGBA_ASTC_4x4_Format, false, 'astc'], 158: [THREE.RGBA_ASTC_4x4_Format, true, 'astc'],
};

function finish(tex, o, srgb, mips) {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = o.repeat === false ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = mips > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.anisotropy = o.anisotropy || 1;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
}

// One image as { levels, width, height, target, srgb, alpha }: transcoded or taken as it is.
async function decode(bytes, caps, o) {
    const k = parseKtx2(bytes);
    if (k.basis) {
        if (!hasCodec('basis')) throw new Error('KTX2: this build has no Basis transcoder');
        const target = pickTarget(caps, { srgb: k.srgb, alpha: k.alpha, twoChannel: o.twoChannel });
        const r = await transcodeKtx2(bytes, target.basis, { skipLevels: o.skipLevels || 0, maxLevels: target.name === 'RGBA8' && !o.keepLevels ? 0 : 0 });
        return { levels: r.levels, width: r.width, height: r.height, target, srgb: k.srgb, alpha: r.alpha };
    }
    const vk = VK[k.vkFormat];
    if (!vk) throw new Error(`KTX2: format ${k.vkFormat} is not supported`);
    if (k.supercompression !== 0) throw new Error('KTX2: supercompressed levels of a plain GPU format are not supported');
    if (vk[2] && !caps[vk[2]]) throw new Error('KTX2: this device cannot sample the format of the file');
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), levels = [];
    const skip = Math.min(k.levelCount - 1, o.skipLevels || 0);
    for (let l = skip; l < k.levelCount; l++) levels.push({ data: u8.slice(k.levels[l].offset, k.levels[l].offset + k.levels[l].length), width: Math.max(1, k.width >> l), height: Math.max(1, k.height >> l) });
    return { levels, width: levels[0].width, height: levels[0].height, target: { name: `vk${k.vkFormat}`, format: vk[0], bytesPerPixel: vk[0] === THREE.RGBAFormat ? 4 : 1, channels: 'rg' }, srgb: vk[1], alpha: true };
}

// o: { skipLevels (drop the largest n levels: weak devices), twoChannel, anisotropy, repeat }
export async function loadKtx2(bytes, renderer, o = {}) {
    const d = await decode(bytes, gpuFormats(renderer), o);
    let tex;
    if (d.target.format === THREE.RGBAFormat) {
        tex = new THREE.DataTexture(d.levels[0].data, d.width, d.height, THREE.RGBAFormat, THREE.UnsignedByteType);
        tex.mipmaps = d.levels.map((l) => ({ data: l.data, width: l.width, height: l.height }));
    } else tex = new THREE.CompressedTexture(d.levels, d.width, d.height, d.target.format, THREE.UnsignedByteType);
    tex.userData.ktx2 = { format: d.target.name, channels: d.target.channels, bytes: d.levels.reduce((a, l) => a + l.data.byteLength, 0) };
    return finish(tex, o, d.srgb, d.levels.length);
}

// A layer per file, all of one size and kind. Levels each file does not have are left out.
export async function loadKtx2Array(list, renderer, o = {}) {
    const caps = gpuFormats(renderer), all = [];
    for (const bytes of list) { all.push(await decode(bytes, caps, o)); if (o.step) o.step(); }
    const first = all[0], n = all.length;
    const levelCount = Math.min(...all.map((d) => d.levels.length));
    for (const d of all) if (d.width !== first.width || d.height !== first.height || d.target.format !== first.target.format) throw new Error('KTX2: the layers of an array must have one size and one format');
    const mipmaps = [];
    for (let l = 0; l < levelCount; l++) {
        const size = first.levels[l].data.byteLength, data = new Uint8Array(size * n);
        for (let i = 0; i < n; i++) data.set(all[i].levels[l].data, i * size);
        mipmaps.push({ data, width: first.levels[l].width, height: first.levels[l].height });
    }
    let tex;
    if (first.target.format === THREE.RGBAFormat) {
        // no compressed format on this device: plain RGBA, the graphics chip makes the smaller levels
        tex = new THREE.DataArrayTexture(mipmaps[0].data, first.width, first.height, n);
        tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
        finish(tex, o, first.srgb, 2);
        tex.generateMipmaps = true;
    } else {
        tex = new THREE.CompressedArrayTexture(mipmaps, first.width, first.height, n, first.target.format, THREE.UnsignedByteType);
        finish(tex, o, first.srgb, levelCount);
    }
    tex.userData.ktx2 = { format: first.target.name, channels: first.target.channels, bytes: mipmaps.reduce((a, m) => a + m.data.byteLength, 0) };
    return tex;
}
