"""Tree trunks and branch structures for SBS - Sandbox Simulator, generated in Blender
(original designs).

    /tmp/bpyenv/bin/python web/tools/blender/world/trees.py -- /tmp/trees.glb
    node web/tools/blender/world/pack.mjs /tmp/trees.glb web/models/world/trees.glb

One trunk with its limbs per kind of tree (TREE in web/src/world/lots.js: 0 broadleaf,
1 pine, 2 palm, 3 cypress, 4 cactus), named `tree<kind>_l0` / `_l1`. Each also carries,
as glTF extras, where its leaves grow: `clusters`, a flat list of 9 numbers per clump
(x, y, z, radius x, y, z, leaf card size, cards at the detailed level, droop), at the
ends of the limbs, so that the game's leaf cards (world/props.js) sit on the branches
instead of on one ball. The sizes are those of the trees the game drew before
(a broadleaf's crown round 5.6 m, a pine 12.5 m, a palm's head at 8.2 m), so the
colliders, the shade and the burning keep fitting.
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib  # noqa: E402
from lib import Model, Palette  # noqa: E402

pal = Palette()
pal.add('bark', 0x5a4632, 0.95, 0.0)
pal.add('barkPine', 0x4e3a2a, 0.95, 0.0)
pal.add('barkPalm', 0x8a7656, 0.95, 0.0)
pal.add('barkPalmDark', 0x6e5c42, 0.95, 0.0)
pal.add('cactus', 0x4f7a3a, 0.8, 0.0)
pal.add('cactusRib', 0x5f8a46, 0.8, 0.0)


def curve(p0, p1, bend, n):
    """Points from p0 to p1 bowed by `bend` (a vector added at the middle)."""
    out = []
    for i in range(n + 1):
        t = i / n
        b = 4 * t * (1 - t)
        out.append(tuple(p0[k] + (p1[k] - p0[k]) * t + bend[k] * b for k in range(3)))
    return out


def taper(r0, r1, n, flare=0.0):
    return [r0 + (r1 - r0) * (i / n) + flare * max(0.0, 1 - i / n * 3) ** 2 for i in range(n + 1)]


# --------------------------------------------------------------------- broadleaf
def broad(m, lod):
    rng = random.Random(11)
    s = 6 if lod == 0 else 5
    n = 5 if lod == 0 else 3
    # the bole, leaning a little, with a flared foot
    bole = curve((0, -0.15, 0), (0.12, 3.3, 0.05), (0.08, 0, -0.06), n)
    m.tube(bole, taper(0.3, 0.22, n, flare=0.16 if lod == 0 else 0.1), s, 'bark', caps=False)
    if lod == 0:
        for k in range(3):     # root buttresses
            a = k * 2 * math.pi / 3 + 0.4
            m.tube([(math.cos(a) * 0.15, 0.35, math.sin(a) * 0.15), (math.cos(a) * 0.55, 0.02, math.sin(a) * 0.55), (math.cos(a) * 0.75, -0.12, math.sin(a) * 0.75)], [0.13, 0.08, 0.03], 3, 'bark', caps=False)
    clusters = []
    limbs = [(0.35, 1.9, 5.4, 1.05), (2.5, 1.7, 5.9, 0.95), (4.4, 1.8, 5.2, 1.0)]
    if lod == 0:
        limbs.append((1.4, 0.7, 6.9, 0.8))
    for (a, reach, top, k) in limbs:
        tip = (0.12 + math.cos(a) * reach, top, 0.05 + math.sin(a) * reach)
        mid_out = (math.cos(a) * 0.4, 0.5, math.sin(a) * 0.4)
        pts = curve((0.12, 3.1, 0.05), tip, mid_out, 3 if lod == 0 else 2)
        m.tube(pts, taper(0.15 * k, 0.04, len(pts) - 1), 5 if lod == 0 else 4, 'bark', caps=False)
        clusters += [tip[0], tip[1] + 0.2, tip[2], 1.45 * k, 1.1 * k, 1.45 * k, 2.0, 20 * k, 0.0]
        # side branches off each limb, each with its clump
        for j in range(2 if lod == 0 else 1):
            p = pts[1 if lod == 0 else 1]
            b = a + (0.9 if j == 0 else -0.9) + rng.uniform(-0.2, 0.2)
            end = (p[0] + math.cos(b) * 1.2, p[1] + 0.5 + rng.uniform(-0.2, 0.3), p[2] + math.sin(b) * 1.2)
            m.tube([p, end], [0.06 * k, 0.025], 3, 'bark', caps=False)
            clusters += [end[0], end[1] + 0.15, end[2], 1.15, 0.9, 1.15, 1.8, 12, 0.0]
    clusters += [0.1, 6.3, 0.0, 1.8, 1.2, 1.8, 2.2, 14, 0.0]          # the crown's middle
    m.extras['clusters'] = clusters


# --------------------------------------------------------------------- pine
def pine(m, lod):
    rng = random.Random(23)
    s = 6 if lod == 0 else 5
    n = 5 if lod == 0 else 3
    stem = curve((0, -0.15, 0), (0.05, 12.6, -0.04), (0.1, 0, 0.05), n)
    m.tube(stem, taper(0.32, 0.06, n, flare=0.12 if lod == 0 else 0.06), s, 'barkPine', caps=False)
    m.sphere(0.06, (0.05, 12.6, -0.04), 'barkPine', seg=5, rings=2)
    clusters = []
    whorls = 6
    for t in range(whorls):
        y = 3.2 + t * 1.55
        r = 2.6 * (1 - t / 6.5) + 0.3
        nb = (5 if lod == 0 else 3) if t < 4 else 3
        for b in range(nb):
            a = b * 2 * math.pi / nb + t * 0.9 + rng.uniform(-0.25, 0.25)
            end = (math.cos(a) * r * 0.85, y - 0.35 * r * 0.4, math.sin(a) * r * 0.85)
            if (lod == 0 and b < 3 and t < 5) or (lod == 1 and t % 2 == 0 and b < 2):
                stub = (end[0] * 0.62, y - 0.1, end[2] * 0.62)        # (the twig ends inside its clump)
                m.tube([(0.03, y + 0.1, 0), stub], [0.08 * (1 - t / 8), 0.025], 3, 'barkPine', caps=False)
            cl = 0.55 * r + 0.3
            clusters += [end[0] * 0.75, end[1] + 0.05, end[2] * 0.75, cl, 0.45, cl, 1.9 * (1 - t / 9), 16 if t < 4 else 10, 0.6]
        if t >= 3:
            clusters += [0.0, y + 0.3, 0.0, r * 0.7, 0.6, r * 0.7, 1.6 * (1 - t / 9), 6, 0.4]
    clusters += [0.05, 12.0, -0.04, 0.45, 0.9, 0.45, 1.1, 6, 0.0]
    m.extras['clusters'] = clusters


# --------------------------------------------------------------------- cypress
def cypress(m, lod):
    s = 6 if lod == 0 else 4
    m.tube(curve((0, -0.1, 0), (0, 3.0, 0), (0.04, 0, 0), 3), taper(0.22, 0.14, 3, flare=0.08), s, 'bark', caps=False)
    clusters = []
    for k, (a, h) in enumerate(((0.3, 7.6), (2.4, 6.9), (4.4, 8.4), (1.3, 5.8))):
        if lod and k == 3:
            continue
        tip = (math.cos(a) * 0.45, h, math.sin(a) * 0.45)
        m.tube(curve((0, 2.6, 0), tip, (math.cos(a) * 0.2, 0, math.sin(a) * 0.2), 3 if lod == 0 else 2), [0.1, 0.07, 0.05, 0.03][: (4 if lod == 0 else 3)], 4, 'bark', caps=False)
    for (y, r, h, n) in ((3.6, 1.05, 1.3, 12), (5.0, 1.2, 1.5, 14), (6.5, 1.05, 1.4, 12), (7.9, 0.75, 1.2, 9), (9.0, 0.4, 0.8, 5)):
        clusters += [0.0, y, 0.0, r, h, r, 1.5, n, 0.0]
    m.extras['clusters'] = clusters


# --------------------------------------------------------------------- palm
def palm(m, lod):
    n = 10 if lod == 0 else 5
    s = 8 if lod == 0 else 5
    pts, rad = [], []
    for i in range(n + 1):
        t = i / n
        pts.append((0.6 * t * t, -0.1 + 8.3 * t, 0.0))
        rad.append(0.23 - 0.07 * t + (0.08 * max(0.0, 1 - t * 6) ** 2))
    if lod == 0:
        # rings of old leaf scars: alternate light and dark bands along the stem
        for i in range(n):
            mat = 'barkPalm' if i % 2 == 0 else 'barkPalmDark'
            m.tube([pts[i], pts[i + 1]], [rad[i] * 1.04, rad[i + 1]], s, mat, caps=False)
    else:
        m.tube(pts, rad, s, 'barkPalm', caps=False)
    # the crown shaft and the frond bases
    m.sphere(0.27, (0.6, 8.15, 0), 'barkPalmDark', seg=s, rings=3 if lod == 0 else 2, scale=(1, 0.8, 1))
    if lod == 0:
        for k in range(6):
            a = k * math.pi / 3
            m.tube([(0.6, 8.1, 0), (0.6 + math.cos(a) * 0.45, 8.25, math.sin(a) * 0.45)], [0.07, 0.03], 4, 'barkPalm', caps=False)


# --------------------------------------------------------------------- cactus
def ribbed(r, n_ribs):
    """A ribbed cross-section as radius per angle step."""
    return [r * (1.0 if k % 2 == 0 else 0.86) for k in range(n_ribs * 2)]


def cactus(m, lod):
    seg_n = 16 if lod == 0 else 10

    def column(x, z, y0, h, r):
        prof = [(r * 0.95, y0), (r, y0 + 0.2), (r, y0 + h - r * 0.6), (r * 0.7, y0 + h - r * 0.15), (0.0, y0 + h)]
        verts = m.lathe(prof, seg_n, 'cactus', at=(x, 0, z), cap_bottom=False)
        # ribs: push every other ring vertex in
        for v in verts:
            px, pz = v.co.x - x, v.co.z - z
            a = math.atan2(pz, px)
            k = round(a / (2 * math.pi) * seg_n) % 2
            if k:
                v.co.x = x + px * 0.86
                v.co.z = z + pz * 0.86
    column(0, 0, -0.1, 4.3, 0.32)
    for (sx, y0, out, up) in ((1, 1.6, 0.75, 1.6), (-1, 2.3, 0.6, 1.1)):
        r = 0.2
        pts = [(0, y0, 0), (sx * out * 0.7, y0 + 0.05, 0), (sx * out, y0 + 0.35, 0)]
        m.tube(pts, r, 8 if lod == 0 else 6, 'cactus', caps=False)
        column(sx * out, 0, y0 + 0.3, up, r)


MODELS = {0: broad, 1: pine, 2: palm, 3: cypress, 4: cactus}


def main():
    out = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else sys.argv[-1]
    lib.reset()
    rows = []
    for kind, fn in MODELS.items():
        for lod in (0, 1):
            m = Model(f'tree{kind}_l{lod}', pal)
            fn(m, lod)
            t = m.tris()
            cards = sum(m.extras.get('clusters', [])[7::9])
            m.finish(ground=True, ao_dist=1.5, ao_strength=0.7, seed=kind * 2 + lod)
            rows.append((kind, lod, t, cards))
    lib.export(os.path.abspath(out))
    for kind, lod, t, cards in rows:
        print(f'tree{kind} lod{lod} {t:5d} trunk triangles, {cards:.0f} leaf cards at the detailed level')


if __name__ == '__main__':
    main()
