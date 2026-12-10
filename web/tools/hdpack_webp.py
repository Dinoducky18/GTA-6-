#!/usr/bin/env python3
"""The rebuilt HD texture pack's pictures (round 26), for web/tools/hdpack_encode.mjs (needs Pillow with WebP).

    python3 -I hdpack_webp.py jobs.json        (prints one JSON result per job, as a list)

A job is one texture set:
  {"id": name, "col": path, "nor": path, "arm": path | null, "ao": path | null, "rough": path | null,
   "gray": false, "out": prefix, "cres": 2048, "nres": 2048 | 0, "ares": 1024,
   "target": {"col": 43.0, "nor": 42.0, "ar": 44.0}, "qmin": 82, "qmax": 97}
  -> <out>_col.webp   the colour, RGB (sets marked gray: every channel's average moved to mid grey, as the build does)
     <out>_nor.webp   the normal map's x and y side by side, ONE grey picture twice as wide as high (lossy WebP keeps
                      grey at full resolution; its colour is stored at half resolution, which a normal map cannot take)
     <out>_ar.webp    occlusion and roughness side by side, one grey picture
Each picture's WebP quality is the lowest in [qmin, qmax] whose PSNR against the resized source reaches the target
(found by halving the range), so a calm surface takes few bytes and a busy one more, for the same fidelity.
"""
import io
import json
import math
import sys

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
LANCZOS = Image.LANCZOS


def fit(im, res):
    return im if im.size == (res, res) else im.resize((res, res), LANCZOS)


def psnr(a, b):
    # a, b: same-size images of one mode; the mean over every channel
    ha, hb = a.tobytes(), b.tobytes()
    n = len(ha)
    if n != len(hb) or n == 0:
        return 0.0
    # (the squared difference through the histogram of the difference image: fast without numpy)
    from PIL import ImageChops
    d = ImageChops.difference(a, b)
    hist = d.histogram()
    bands = len(d.getbands())
    se = 0
    for i, c in enumerate(hist):
        v = i % 256
        se += c * v * v
    mse = se / (n if bands else 1)
    return 99.0 if mse <= 0 else 10 * math.log10(65025.0 / mse)


def webp(im, q):
    b = io.BytesIO()
    im.save(b, 'WEBP', quality=q, method=6)
    return b.getvalue()


def best(im, target, qmin, qmax):
    """The smallest quality reaching the target PSNR (the highest when none does). A colour picture is measured on its
    brightness (luma), where the eye sees detail: WebP keeps colour at half resolution whatever the quality, so a
    measure over the three channels would only buy bytes that cannot be seen."""
    mode = im.mode
    ref = im.convert('L') if mode == 'RGB' else im
    cache = {}

    def at(q):
        if q not in cache:
            data = webp(im, q)
            back = Image.open(io.BytesIO(data)).convert('L' if mode == 'RGB' else mode)
            cache[q] = (data, psnr(ref, back))
        return cache[q]

    lo, hi = qmin, qmax
    if at(hi)[1] < target:
        return hi, at(hi)
    while lo < hi:
        mid = (lo + hi) // 2
        if at(mid)[1] >= target:
            hi = mid
        else:
            lo = mid + 1
    return lo, at(lo)


def gray_shift(col):
    chans = col.split()
    out = []
    for c in chans:
        h = c.histogram()
        n = sum(h) or 1
        a = sum(i * v for i, v in enumerate(h)) / n
        k = 128.0 / max(a, 1.0)
        out.append(c.point(lambda v, k=k: min(255, int(v * k + 0.5))))
    return Image.merge('RGB', out)


def side(a, b):
    w, h = a.size
    im = Image.new('L', (w * 2, h))
    im.paste(a, (0, 0))
    im.paste(b, (w, 0))
    return im


def job(j):
    out = {'id': j['id'], 'maps': {}}
    qmin, qmax = j.get('qmin', 82), j.get('qmax', 97)
    tg = j['target']
    col = fit(Image.open(j['col']).convert('RGB'), j['cres'])
    if j.get('gray'):
        col = gray_shift(col)
    pics = [('col', col)]
    if j.get('nres'):
        nor = fit(Image.open(j['nor']).convert('RGB'), j['nres'])
        r, g, _ = nor.split()
        pics.append(('nor', side(r, g)))
    ares = j['ares']
    if j.get('arm'):
        arm = fit(Image.open(j['arm']).convert('RGB'), ares)
        ao, rough = arm.split()[0], arm.split()[1]
    else:
        ao = fit(Image.open(j['ao']).convert('L'), ares) if j.get('ao') else Image.new('L', (ares, ares), 255)
        rough = fit(Image.open(j['rough']).convert('L'), ares) if j.get('rough') else Image.new('L', (ares, ares), 204)
    pics.append(('ar', side(ao, rough)))
    out['rough'] = round(rough.resize((1, 1), Image.BOX).getpixel((0, 0)) / 255, 3)
    cm = col.resize((1, 1), Image.BOX).getpixel((0, 0))
    out['avg'] = [round(c / 255, 4) for c in cm]
    for k, im in pics:
        q, (data, p) = best(im, tg[k], qmin, qmax)
        path = '%s_%s.webp' % (j['out'], k)
        with open(path, 'wb') as f:
            f.write(data)
        out['maps'][k] = {'q': q, 'psnr': round(p, 2), 'bytes': len(data), 'w': im.size[0], 'h': im.size[1]}
    return out


def main():
    jobs = json.load(open(sys.argv[1]))
    res = []
    for j in jobs:
        try:
            res.append(job(j))
        except Exception as e:  # noqa: BLE001 (reported per set)
            res.append({'id': j.get('id'), 'error': str(e)})
    print(json.dumps(res))


if __name__ == '__main__':
    main()
