// Turns the texture sets of an asset profile into KTX2 (Basis Universal) files, so that
// the game can put them on the graphics card compressed (a quarter of the memory or less)
// instead of as plain RGBA.
//
//   node web/tools/make_ktx2.mjs [--profile standard] [--out ktx] [--quality 150] [--only id,id]
//   node web/build.mjs --size ktx        # NeonHarbor-ktx.html: the same game, KTX2 textures inside
//
// It reads web/assets/<profile>/index.json, and for every texture set writes into
// web/assets/<out>/tex/:
//   <id>_col.ktx2   colour, ETC1S, sRGB, with mip levels
//   <id>_nor.ktx2   the normal map's x in RGB and y in alpha (two separate ETC1S slices:
//                   each keeps its precision), linear, with mip levels
//   <id>_ar.ktx2    occlusion in RGB, roughness in alpha, the same way
// Everything else of the profile (models, cut-out sheets, the sky) is linked as it is,
// and web/assets/<out>/index.json lists the lot ("ktx2": true on the texture sets).
//
// The encoder is Binomial's own Basis Universal v2_50 build (JavaScript + WebAssembly),
// taken once from the npm registry (the package @babylonjs/ktx2encoder redistributes it
// unmodified) into web/tools/.cache/ and checked against its SHA-1. Images are decoded
// by python3 with Pillow, as in fetch_assets.mjs. No npm packages are installed.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encoder, pixels, encodeKtx2 } from './ktx2enc.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const profile = arg('profile', 'standard'), out = arg('out', 'ktx'), quality = Number(arg('quality', 150)), only = arg('only', '');
// (the encoder, the image reader and the encoding itself are shared with fetch_assets.mjs: tools/ktx2enc.mjs)
const encode = (m, img, srgb, q) => encodeKtx2(m, img, { srgb, mode: 'etc1s', q });

const srcDir = path.join(WEB, 'assets', profile), outDir = path.join(WEB, 'assets', out);
const index = JSON.parse(fs.readFileSync(path.join(srcDir, 'index.json'), 'utf8'));
fs.mkdirSync(path.join(outDir, 'tex'), { recursive: true });
const m = await encoder();
const t0 = Date.now();
const setIds = new Set(index.textures.map((t) => t.id));
const BIG = Math.max(...index.textures.map((t) => t.res));
const SIZES = { col: Number(arg('col', 1024)), nor: Number(arg('nor', 1024)), ar: Number(arg('ar', 512)) };
const files = [];
let before = 0, after = 0;
for (const f of index.files) {
    const mt = f.name.match(/^(.*)_(col|nor|ar)\.webp$/);
    const src = path.join(WEB, f.file);
    if (!mt || !setIds.has(mt[1]) || (only && !only.split(',').includes(mt[1]))) {
        // not a texture set's image: the same file, linked into the new profile
        const rel = path.relative(srcDir, src), dst = path.join(outDir, rel);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        if (!fs.existsSync(dst)) fs.copyFileSync(src, dst);
        files.push({ name: f.name, file: path.relative(WEB, dst).split(path.sep).join('/'), bytes: f.bytes });
        continue;
    }
    const name = `${mt[1]}_${mt[2]}.ktx2`, dst = path.join(outDir, 'tex', name);
    if (!fs.existsSync(dst) || fs.statSync(dst).mtimeMs < fs.statSync(src).mtimeMs) {
        // every layer of an array texture has one size: the largest sets keep theirs, the rest are brought to SIZES
        const set = index.textures.find((t) => t.id === mt[1]);
        const img = pixels(src, mt[2] === 'col' ? 'rgb' : 'xy', mt[2] === 'col' ? (set.res === BIG ? BIG : SIZES.col) : SIZES[mt[2]]);
        if (img.w % 4 || img.h % 4) throw new Error(`${f.name}: the size must be a multiple of four`);
        fs.writeFileSync(dst, encode(m, img, mt[2] === 'col', mt[2] === 'col' ? quality : Math.min(255, quality + 40)));
    }
    const bytes = fs.statSync(dst).size;
    before += f.bytes; after += bytes;
    files.push({ name, file: path.relative(WEB, dst).split(path.sep).join('/'), bytes });
    process.stdout.write(`  ${name}: ${(f.bytes / 1024).toFixed(0)} KB of WebP -> ${(bytes / 1024).toFixed(0)} KB\n`);
}
const textures = index.textures.map((t) => (only && !only.split(',').includes(t.id) ? t : { ...t, ktx2: true }));
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify({ ...index, ktx2: SIZES, textures, files }, null, 1));
console.log(`wrote web/assets/${out}/index.json: texture sets ${(before / 1048576).toFixed(1)} MB of WebP -> ${(after / 1048576).toFixed(1)} MB of KTX2 in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
