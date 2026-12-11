#!/usr/bin/env python3
# Round 27: the before/after picture sheets. Reads the studio's pictures (node web/test/studio.mjs sheet ...,
# NH_TAG=r27cars/before from the old build and NH_TAG=r27cars/after from the new one) and writes one JPEG per
# model: the top row before, the bottom row after; front three-quarter, side, rear three-quarter, the face, and (round 28)
# the cabin and the engine when the pictures have them (NH_INSIDE, web/test/studio.mjs).
#   python3 web/tools/carsheet_compose.py web/test/shots/r27cars id,id,...
import sys, os
from PIL import Image, ImageDraw
d, ids = sys.argv[1], sys.argv[2].split(',')
views = ['front34', 'side', 'rear34', 'face', 'interior', 'engine']
for i in ids:
    rows = []
    for tag in ['before', 'after']:
        ims = []
        for v in views:
            p = os.path.join(d, f'{tag}_{i}_{v}.png')
            ims.append(Image.open(p).convert('RGB') if os.path.exists(p) else None)
        rows.append(ims)
    w, h = next(im for r in rows for im in r if im).size
    nv = max(c + 1 for r in rows for c, im in enumerate(r) if im)
    tw, th = 400, int(400 * h / w)
    out = Image.new('RGB', (tw * nv, th * 2), (90, 90, 90))
    dr = ImageDraw.Draw(out)
    for r, ims in enumerate(rows):
        for c, im in enumerate(ims):
            if im: out.paste(im.resize((tw, th), Image.LANCZOS), (c * tw, r * th))
        dr.rectangle([4, r * th + 4, 92, r * th + 24], fill=(5, 26, 83))
        dr.text((10, r * th + 8), 'BEFORE' if r == 0 else 'AFTER', fill=(255, 200, 55))
    os.makedirs(os.path.join(d, 'compare'), exist_ok=True)
    out.save(os.path.join(d, 'compare', f'{i}.jpg'), quality=86)
    print('wrote', os.path.join(d, 'compare', f'{i}.jpg'))
