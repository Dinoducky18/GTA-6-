#!/usr/bin/env python3
"""Paints out the project logo printed on some of the CC0 shirts (the game shows no logos).

    python3 people_logo.py <dir with people_*.webp>

A print is found as the pixels of a shirt whose colour is far from the cloth's own (the
median of the box it is in); they are replaced by the smoothed cloth around them.
A marker file records that a texture has been done.
"""
import os
import sys

from PIL import Image, ImageFilter, ImageChops

# texture -> boxes (in 0..1 of the image, origin top left) that hold a print
BOXES = {
    'people_male_casualsuit02.webp': [(0.44, 0.07, 0.66, 0.26)],
    'people_male_casualsuit04.webp': [(0.47, 0.07, 0.66, 0.26)],
    'people_male_casualsuit06.webp': [(0.40, 0.10, 0.68, 0.22), (0.17, 0.10, 0.30, 0.18), (0.70, 0.13, 0.78, 0.19)],
    'people_female_casualsuit01.webp': [(0.68, 0.13, 0.89, 0.34)],
    'people_female_casualsuit02.webp': [(0.69, 0.09, 0.90, 0.34)],
}


def clean(path, boxes):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    for (x0, y0, x1, y1) in boxes:
        box = (int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h))
        reg = im.crop(box)
        px = sorted(reg.resize((48, 48), Image.BOX).getdata(), key=lambda c: c[0] + c[1] + c[2])
        med = Image.new('RGB', reg.size, tuple(sorted(c[k] for c in px)[len(px) // 2] for k in range(3)))
        # the print: whatever is far from the cloth's own colour
        diff = ImageChops.difference(reg, med)
        r, g, b = diff.split()
        far = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v > 34 else 0)
        mask = far.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(2))
        cloth = reg.copy()
        cloth.paste(med, (0, 0), far.filter(ImageFilter.MaxFilter(7)))
        cloth = cloth.filter(ImageFilter.GaussianBlur(5))
        reg.paste(cloth, (0, 0), mask)
        im.paste(reg, box)
    im.save(path, 'WEBP', quality=82, method=6)


def main():
    d = sys.argv[1]
    for name, boxes in BOXES.items():
        p = os.path.join(d, name)
        mark = p + '.nologo'
        if os.path.exists(p) and not os.path.exists(mark):
            clean(p, boxes)
            open(mark, 'w').close()


main()
