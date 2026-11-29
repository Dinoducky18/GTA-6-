#!/usr/bin/env python3
"""Image conversion for web/tools/fetch_assets.mjs (needs Pillow with WebP).

    python3 convert_images.py jobs.json

jobs.json is a list of jobs; results (sizes, average colours) are printed as JSON.

  {"op": "set", "col": path, "nor": path, "arm": path | null, "ao": path | null,
   "rough": path | null, "out": prefix, "res": 1024, "nres": 1024, "ares": 512,
   "gray": false, "q": 80, "qn": 76, "qa": 72}
        -> <out>_col.webp, <out>_nor.webp, <out>_ar.webp (red occlusion, green roughness);
        with "png": true the same as lossless PNG (what the KTX2 encoder reads); "pngcol": true
        only the colour as PNG
  {"op": "detail", "parts": [{"ch": "r", "file": path, "invert": false}, ...], "out": path,
   "res": 1024, "q": 80}   -> one RGB WebP whose channels are the given grey pictures
  {"op": "pano", "in": path, "out": path, "width": 1024, "q": 82}   -> a 2:1 panorama
  {"op": "atlas", "col": path, "alpha": path, "out": prefix, "res": 512, "q": 68}
        -> <out>.webp with transparency
  {"op": "tex", "in": path, "out": path, "size": 256, "q": 70, "alpha": false}
        -> one resized WebP (with transparency when alpha is true and the image has it)
  {"op": "unzip", "zip": path, "dir": path}
"""
import json
import os
import sys
import zipfile

from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
LANCZOS = Image.LANCZOS


def fit(im, res):
    if im.size != (res, res):
        im = im.resize((res, res), LANCZOS)
    return im


def save_webp(im, path, q):
    # (a path ending in .png is written losslessly: the intermediate pictures the KTX2 encoder reads)
    if path.endswith('.png'):
        im.save(path, 'PNG', compress_level=1)
    else:
        im.save(path, 'WEBP', quality=q, method=6)
    return os.path.getsize(path)


def mean_rgb(im):
    small = im.convert('RGB').resize((32, 32), Image.BOX)
    px = list(small.getdata())
    n = len(px)
    return [sum(p[i] for p in px) / n for i in range(3)]


def op_set(j):
    out = {}
    res = j['res']
    ext = '.png' if j.get('png') else '.webp'
    ecol = '.png' if j.get('pngcol') else ext
    col = fit(Image.open(j['col']).convert('RGB'), res)
    avg = mean_rgb(col)
    if j.get('gray'):
        # shift the average of every channel to mid grey: detail stays, the game tints
        chans = col.split()
        chans = [c.point(lambda v, k=128.0 / max(a, 1.0): min(255, int(v * k + 0.5))) for c, a in zip(chans, avg)]
        col = Image.merge('RGB', chans)
        avg = mean_rgb(col)
    out['col'] = save_webp(col, j['out'] + '_col' + ecol, j['q'])
    out['avg'] = [round(a / 255, 4) for a in avg]
    nor = fit(Image.open(j['nor']).convert('RGB'), j['nres'])
    out['nor'] = save_webp(nor, j['out'] + '_nor' + ext, j['qn'])
    # occlusion in red, roughness in green
    ares = j['ares']
    if j.get('arm'):
        arm = fit(Image.open(j['arm']).convert('RGB'), ares)
        ao, rough = arm.split()[0], arm.split()[1]
    else:
        ao = fit(Image.open(j['ao']).convert('L'), ares) if j.get('ao') else Image.new('L', (ares, ares), 255)
        rough = fit(Image.open(j['rough']).convert('L'), ares) if j.get('rough') else Image.new('L', (ares, ares), 204)
    out['ar'] = save_webp(Image.merge('RGB', (ao, rough, Image.new('L', (ares, ares), 0))), j['out'] + '_ar' + ext, j['qa'])
    out['rough'] = round(sum(rough.resize((16, 16), Image.BOX).getdata()) / 256 / 255, 3)
    return out


def op_atlas(j):
    res = j['res']
    src = Image.open(j['col'])
    if j.get('alpha'):
        a = Image.open(j['alpha']).convert('L')
    elif src.mode in ('RGBA', 'LA'):
        a = src.getchannel('A')
    else:
        a = Image.new('L', src.size, 255)
    col = fit(src.convert('RGB'), res)
    a = fit(a, res)
    # carry the colour of the cut-outs into the clear parts, so that compression and
    # texture filtering never pull black in at their edges
    avg = Image.composite(col, Image.new('RGB', col.size, (0, 0, 0)), a).resize((1, 1), Image.BOX).getpixel((0, 0))
    cover = max(1, a.resize((1, 1), Image.BOX).getpixel((0, 0)))
    fill = tuple(min(255, int(c * 255 / cover)) for c in avg)
    mask = a.point(lambda v: 255 if v > 24 else 0)
    base = Image.composite(col, Image.new('RGB', col.size, fill), mask)
    for _ in range(4):
        base = Image.composite(col, base.filter(ImageFilter.GaussianBlur(5)), mask)
    rgba = base.convert('RGBA')
    rgba.putalpha(a)
    rgba.save(j['out'] + '.webp', 'WEBP', quality=j['q'], method=6, exact=True)
    return {'bytes': os.path.getsize(j['out'] + '.webp')}


def op_tex(j):
    im = Image.open(j['in'])
    size = j['size']
    if j.get('alphaFile'):
        im = im.convert('RGBA')
        im.putalpha(Image.open(j['alphaFile']).convert('L').resize(im.size, LANCZOS))
    has_alpha = im.mode in ('RGBA', 'LA', 'PA') or (im.mode == 'P' and 'transparency' in im.info)
    if j.get('alpha') and has_alpha and im.convert('RGBA').getchannel('A').getextrema()[0] < 250:
        im = im.convert('RGBA').resize((size, size), LANCZOS)
        im.save(j['out'], 'WEBP', quality=j['q'], method=6, exact=True)
        return {'bytes': os.path.getsize(j['out']), 'alpha': True}
    im = im.convert('RGB').resize((size, size), LANCZOS)
    return {'bytes': save_webp(im, j['out'], j['q']), 'alpha': False}


def op_pano(j):
    im = Image.open(j['in']).convert('RGB')
    w = j['width']
    im = im.resize((w, w // 2), LANCZOS)
    return {'bytes': save_webp(im, j['out'], j['q'])}


def op_detail(j):
    res = j['res']
    chans = {'r': None, 'g': None, 'b': None}
    for p in j['parts']:
        im = fit(Image.open(p['file']).convert('L'), res)
        if p.get('invert'):
            im = im.point(lambda v: 255 - v)
        # stretch to the full range: the shaders read thresholds
        lo, hi = im.getextrema()
        if hi > lo:
            im = im.point(lambda v, lo=lo, hi=hi: int((v - lo) * 255 / (hi - lo)))
        chans[p['ch']] = im
    for k in chans:
        if chans[k] is None:
            chans[k] = Image.new('L', (res, res), 0)
    return {'bytes': save_webp(Image.merge('RGB', (chans['r'], chans['g'], chans['b'])), j['out'], j['q'])}


def op_unzip(j):
    os.makedirs(j['dir'], exist_ok=True)
    names = []
    with zipfile.ZipFile(j['zip']) as z:
        for info in z.infolist():
            name = os.path.basename(info.filename)
            if not name or info.is_dir():
                continue
            if not name.lower().endswith(('.jpg', '.jpeg', '.png')):
                continue
            target = os.path.join(j['dir'], name)
            with z.open(info) as src, open(target, 'wb') as dst:
                dst.write(src.read())
            names.append(name)
    return {'files': names}


OPS = {'set': op_set, 'atlas': op_atlas, 'tex': op_tex, 'pano': op_pano, 'unzip': op_unzip, 'detail': op_detail}


def main():
    jobs = json.load(open(sys.argv[1]))
    results = []
    for j in jobs:
        try:
            results.append(OPS[j['op']](j))
        except Exception as e:  # report, the caller decides
            results.append({'error': f'{type(e).__name__}: {e}'})
    json.dump(results, sys.stdout)


if __name__ == '__main__':
    main()
