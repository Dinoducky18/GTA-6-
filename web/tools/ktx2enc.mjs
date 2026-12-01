// The KTX2 (Basis Universal) encoder shared by web/tools/fetch_assets.mjs (the texture
// sets of the full build) and web/tools/make_ktx2.mjs (KTX2 from an existing WebP profile).
//
// The encoder is Binomial's own Basis Universal v2_50 build (JavaScript + WebAssembly),
// taken once from the npm registry (the package @babylonjs/ktx2encoder redistributes it
// unmodified) into web/tools/.cache/ and checked against its SHA-1. Images are decoded by
// python3 with Pillow. No npm packages are installed.
//
//   const m = await encoder();
//   const img = pixels(file, 'rgb' | 'xy', size);       // RGBA bytes, resized to size x size
//   const buf = encodeKtx2(m, img, { srgb, mode: 'etc1s' | 'uastc', q });
//
// Layouts: 'rgb' keeps the colour; 'xy' puts red in RGB and green in alpha (two-channel
// data: a normal map's x and y, or occlusion and roughness), so that the game can
// transcode it to BC5 (two channels, one byte a pixel) or read red and alpha elsewhere.
// Modes: 'etc1s' is small on disk (about 1 bit a pixel) and a little blocky; 'uastc' keeps
// almost all the detail when the game transcodes it to BC7 / ASTC / BC5 (rate-distortion
// tuned and Zstandard-packed, about 3-5 bits a pixel on disk). Both carry every mip level,
// so the game never makes mip maps itself and a weaker device starts at a smaller level.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ENCODER = { url: 'https://registry.npmjs.org/@babylonjs/ktx2encoder/-/ktx2encoder-9.37.1.tgz', sha1: 'bcbba5bbac20ad878cb615eedacf099ff93e22f7', dir: path.join(WEB, 'tools', '.cache', 'ktx2encoder-9.37.1') };

let cached = null;
export async function encoder() {
    if (cached) return cached;
    const wasmDir = path.join(ENCODER.dir, 'package', 'wasm');
    if (!fs.existsSync(path.join(wasmDir, 'basis_encoder.wasm'))) {
        console.log(`downloading the Basis encoder: ${ENCODER.url}`);
        const res = await fetch(ENCODER.url, { headers: { 'user-agent': 'asset-tool' } });
        if (!res.ok) throw new Error(`download failed: ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        const sha = crypto.createHash('sha1').update(buf).digest('hex');
        if (sha !== ENCODER.sha1) throw new Error(`the encoder package is not the expected file (SHA-1 ${sha})`);
        fs.mkdirSync(ENCODER.dir, { recursive: true });
        const tgz = path.join(ENCODER.dir, 'package.tgz');
        fs.writeFileSync(tgz, buf);
        const r = spawnSync('tar', ['-xzf', tgz, '-C', ENCODER.dir, 'package/wasm', 'package/NOTICE.md'], { stdio: 'inherit' });
        if (r.status !== 0) throw new Error('could not unpack the encoder package');
    }
    const BASIS = createRequire(import.meta.url)(path.join(wasmDir, 'basis_encoder.js'));
    const quiet = () => {};
    const m = await BASIS({ wasmBinary: fs.readFileSync(path.join(wasmDir, 'basis_encoder.wasm')), print: quiet, printErr: quiet });
    m.initializeBasis();
    cached = m;
    return m;
}

// RGBA bytes of an image file (python3 + Pillow), optionally with channels moved.
export function pixels(file, layout, size) {
    const code = [
        'import sys', 'from PIL import Image',
        'im = Image.open(sys.argv[1]).convert("RGBA")',
        's = int(sys.argv[3])',
        'im = im.resize((s, s), Image.LANCZOS) if s and im.size != (s, s) else im',
        'r, g, b, a = im.split()',
        'im = Image.merge("RGBA", (r, r, r, g)) if sys.argv[2] == "xy" else Image.merge("RGBA", (r, g, b, Image.new("L", im.size, 255)))',
        'sys.stdout.buffer.write(im.size[0].to_bytes(4, "little") + im.size[1].to_bytes(4, "little") + im.tobytes())',
    ].join('\n');
    const r = spawnSync('python3', ['-I', '-c', code, file, layout, String(size || 0)], { maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(`python3 could not read ${file}: ${String(r.stderr).slice(0, 300)}`);
    const w = r.stdout.readUInt32LE(0), h = r.stdout.readUInt32LE(4);
    return { w, h, rgba: new Uint8Array(r.stdout.buffer, r.stdout.byteOffset + 8, w * h * 4) };
}

// o: { srgb, mode: 'etc1s' | 'uastc', q (ETC1S quality 1..255, or UASTC rate-distortion
// strength: higher is smaller and softer, 0.5..3), fast (UASTC only: no rate-distortion pass) }
export function encodeKtx2(m, img, o = {}) {
    if (img.w % 4 || img.h % 4) throw new Error('KTX2: the size must be a multiple of four');
    const e = new m.BasisEncoder();
    try {
        e.setCreateKTX2File(true);
        e.setTexType(m.basis_texture_type.cBASISTexType2D.value);
        const srgb = !!o.srgb;
        e.setPerceptual(srgb); e.setMipSRGB(srgb); e.setKTX2AndBasisSRGBTransferFunc(srgb);
        e.setMipGen(true); e.setYFlip(false);
        if (o.mode === 'uastc' && o.fast) {
            // (the HD pack, web/tools/fetch_hd_assets.mjs: the fastest UASTC packing and no rate-distortion pass:
            // about 3 s instead of 150 s for a 2048 px picture here, the same size on disk after Zstandard, and
            // the most detail kept, since nothing is traded away for size)
            e.setFormatMode(m.basis_tex_format.cUASTC_LDR_4x4.value);
            e.setPackUASTCFlags(0);
            e.setRDOUASTC(false);
            e.setKTX2UASTCSupercompression(true);
        } else if (o.mode === 'uastc') {
            e.setFormatMode(m.basis_tex_format.cUASTC_LDR_4x4.value);
            e.setPackUASTCFlags(2);                     // (a middle encoding effort)
            e.setRDOUASTC(true);
            e.setRDOUASTCQualityScalar(o.q ?? 1.5);
            e.setRDOUASTCDictSize(8192);
            e.setKTX2UASTCSupercompression(true);       // Zstandard
        } else {
            e.setFormatMode(m.basis_tex_format.cETC1S.value);
            e.setQualityLevel(o.q ?? 190); e.setETC1SCompressionLevel(2);
        }
        if (!e.setSliceSourceImage(0, img.rgba, img.w, img.h, 0)) throw new Error('the encoder rejected the image');
        const buf = new Uint8Array(img.w * img.h * 6 + 65536);
        const n = e.encode(buf);
        if (!n) throw new Error('the encoder produced nothing');
        return Buffer.from(buf.buffer, 0, n);
    } finally { e.delete(); }
}
