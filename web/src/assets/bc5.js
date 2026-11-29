// Two-channel pictures (a normal map's x and y, occlusion and roughness) packed to BC5 in
// the page, so that the graphics card holds them at one byte a pixel instead of two (RG8),
// with every mip level made here. BC5 is two BC4 blocks per 4 x 4 pixels: each keeps a
// lightest and a darkest value and a 3-bit step between them for every pixel. It is the
// format the big engines use for normal maps; the only cost is a small loss of precision
// in blocks with both very light and very dark pixels. The encoder is deliberately the
// simple one (end points = the block's own extremes, nearest step): about 15 ms for a
// 1024 x 1024 picture on a laptop, done once while the loading screen shows.
//
//   rgMips(rg, size)            -> [{ data: Uint8Array (RG8), width, height }, ...] down to 1 x 1
//   encodeBc5(rg, w, h)         -> Uint8Array of BC5 blocks (16 bytes per 4 x 4 block)
//   bc5Levels(rg, size)         -> [{ data, width, height }] BC5 mip levels, for a CompressedArrayTexture

// The next mip level of an RG8 picture (2 x 2 box).
function halve(src, w, h) {
    const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1), out = new Uint8Array(w2 * h2 * 2);
    for (let y = 0; y < h2; y++) {
        const y0 = Math.min(h - 1, y * 2), y1 = Math.min(h - 1, y * 2 + 1);
        for (let x = 0; x < w2; x++) {
            const x0 = Math.min(w - 1, x * 2), x1 = Math.min(w - 1, x * 2 + 1);
            const a = (y0 * w + x0) * 2, b = (y0 * w + x1) * 2, c = (y1 * w + x0) * 2, d = (y1 * w + x1) * 2, o = (y * w2 + x) * 2;
            out[o] = (src[a] + src[b] + src[c] + src[d] + 2) >> 2;
            out[o + 1] = (src[a + 1] + src[b + 1] + src[c + 1] + src[d + 1] + 2) >> 2;
        }
    }
    return out;
}

export function rgMips(rg, size) {
    const out = [{ data: rg, width: size, height: size }];
    let w = size, h = size, cur = rg;
    while (w > 1 || h > 1) { cur = halve(cur, w, h); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); out.push({ data: cur, width: w, height: h }); }
    return out;
}

// palette order of a BC4 block with r0 > r1: index 0 = r0, 1 = r1, 2..7 = (6r0 + r1)/7 ... (r0 + 6r1)/7
const ORDER = [1, 7, 6, 5, 4, 3, 2, 0];       // step k (0 = darkest .. 7 = lightest) -> index
const px = new Uint8Array(16);

function bc4Block(out, o) {
    let lo = 255, hi = 0;
    for (let i = 0; i < 16; i++) { const v = px[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    out[o] = hi; out[o + 1] = lo;
    // 48 bits of 3-bit indices, little endian, pixel 0 first
    let bits0 = 0, bits1 = 0;        // two 24-bit halves (pixels 0-7, 8-15)
    if (hi > lo) {
        const k = 7 / (hi - lo);
        for (let i = 0; i < 16; i++) {
            const idx = ORDER[Math.round((px[i] - lo) * k)];
            if (i < 8) bits0 |= idx << (3 * i); else bits1 |= idx << (3 * (i - 8));
        }
    }
    out[o + 2] = bits0 & 255; out[o + 3] = (bits0 >> 8) & 255; out[o + 4] = (bits0 >> 16) & 255;
    out[o + 5] = bits1 & 255; out[o + 6] = (bits1 >> 8) & 255; out[o + 7] = (bits1 >> 16) & 255;
}

export function encodeBc5(rg, w, h) {
    const bw = Math.max(1, Math.ceil(w / 4)), bh = Math.max(1, Math.ceil(h / 4));
    const out = new Uint8Array(bw * bh * 16);
    let o = 0;
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
        for (let ch = 0; ch < 2; ch++) {
            for (let j = 0; j < 4; j++) {
                const y = Math.min(h - 1, by * 4 + j);
                for (let i = 0; i < 4; i++) { const x = Math.min(w - 1, bx * 4 + i); px[j * 4 + i] = rg[(y * w + x) * 2 + ch]; }
            }
            bc4Block(out, o);
            o += 8;
        }
    }
    return out;
}

export function bc5Levels(rg, size) {
    return rgMips(rg, size).map((l) => ({ data: encodeBc5(l.data, l.width, l.height), width: l.width, height: l.height }));
}
