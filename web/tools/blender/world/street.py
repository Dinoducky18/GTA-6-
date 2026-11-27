"""Street furniture for SBS - Sandbox Simulator, generated in Blender (original designs).

    /tmp/bpyenv/bin/python web/tools/blender/world/street.py web/models/world/street_raw.glb
    node web/tools/blender/world/pack.mjs web/models/world/street_raw.glb web/models/world/street.glb

Every model is made at two levels of detail: `<name>_l0` (Medium and up) and `<name>_l1`
(Low and Very low). Sizes, heights and the places other code relies on (the lamp's head,
the traffic lights' lenses, the bus shelter's glass, the billboard's face) are those of
the box shapes they replace in web/src/world/props.js, so the collision, the glows, the
signal bulbs and the glass keep working.
"""

import math
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib  # noqa: E402
from lib import Model, Palette  # noqa: E402

pal = Palette()
pal.add('pole', 0x56606a, 0.45, 0.7)          # painted steel, dark grey-green
pal.add('poleDark', 0x26292b, 0.5, 0.7)
pal.add('galv', 0x9aa0a4, 0.4, 0.85)           # galvanised steel
pal.add('lamp', 0xfff1c8, 0.3, 0.0, 1.0)       # lit lamp glass (glows at night)
pal.add('lampWarm', 0xffe2a8, 0.3, 0.0, 1.0)
pal.add('lens', 0x15171a, 0.08, 0.2)           # dark signal lens (the bulbs light it)
pal.add('housing', 0x1c1d1f, 0.55, 0.45)
pal.add('yellow', 0xffc837, 0.5, 0.2)
pal.add('white', 0xf0f0ee, 0.5, 0.1)
pal.add('green', 0x1f6b3a, 0.5, 0.2)
pal.add('glass', 0x9fc4d8, 0.05, 0.6)
pal.add('ad', 0xf2f0ea, 0.4, 0.0, 0.6)          # back-lit poster
pal.add('wood', 0x8a5a32, 0.85, 0.0)
pal.add('woodDark', 0x6a4426, 0.9, 0.0)
pal.add('iron', 0x2a2c2e, 0.55, 0.7)
pal.add('red', 0xc0261f, 0.5, 0.3, 0, 0)
pal.add('blue', 0x1f4f9f, 0.5, 0.3)
pal.add('binGreen', 0x2f4a36, 0.55, 0.3)
pal.add('orange', 0xff6a1a, 0.6, 0.0)
pal.add('reflect', 0xf4f4f4, 0.3, 0.2, 0.35)    # retro-reflective band
pal.add('rubber', 0x1e1e1e, 0.95, 0.0)
pal.add('concrete', 0x9a978f, 0.9, 0.0)
pal.add('boxGrey', 0x6a6e72, 0.5, 0.6)
pal.add('phoneBlue', 0x2a5aa0, 0.5, 0.3)
pal.add('sign', 0xf4f4f2, 0.4, 0.0, 0.8)


def seg(lod, hi, lo):
    return hi if lod == 0 else lo


# --------------------------------------------------------------------- street lamp
# pole 7.6 m, the arm reaching 1.95 m over the road (+z), the head at 7.4-7.6 m
def street_lamp(m, lod):
    s = seg(lod, 10, 6)
    m.no_ao.add('lamp')
    if lod == 0:
        m.lathe([(0.21, 0), (0.21, 0.06), (0.17, 0.1), (0.15, 0.45), (0.12, 0.52), (0.1, 0.62)], s, 'pole', cap_top=False)
    else:
        m.lathe([(0.19, 0), (0.14, 0.12), (0.1, 0.62)], s, 'pole', cap_top=False, cap_bottom=False)
    m.cyl(0.1, 0.066, 6.75, seg(lod, 8, 6), (0, 0.6, 0), 'pole', caps=False)
    if lod == 0:
        m.cyl(0.115, 0.115, 0.08, 8, (0, 2.6, 0), 'pole')                  # a collar
        m.box(0.09, 0.32, 0.03, (0, 1.05, -0.13), 'poleDark', bevel=0.01)  # the service hatch
    # the arm: a sweep up and out, and a brace under it
    arm = [(0, 7.25, 0), (0, 7.5, 0.25), (0, 7.62, 0.7), (0, 7.62, 1.25), (0, 7.58, 1.7)]
    if lod:
        arm = [arm[0], arm[2], arm[4]]
    m.tube(arm, 0.045, seg(lod, 6, 4), 'pole')
    m.sphere(0.07, (0, 7.31, 0), 'pole', seg=seg(lod, 8, 6), rings=2)
    if lod == 0:
        m.tube([(0, 6.7, 0.05), (0, 7.1, 0.45), (0, 7.55, 0.95)], 0.022, 4, 'pole')
    # the head: a long shallow shell with the lit glass underneath
    m.sphere(1.0, (0, 7.5, 1.95), 'pole', seg=seg(lod, 10, 8), rings=seg(lod, 3, 2), scale=(0.22, 0.12, 0.45), half=True)
    m.lathe([(0.0, 0.0), (1.0, 0.0), (0.9, -0.35)], seg(lod, 10, 8), 'lamp', at=(0, 7.5, 1.95), scale=(0.2, 0.12, 0.41), cap_top=False, cap_bottom=False)
    m.lathe([(0.9, -0.35), (0.0, -0.4)], seg(lod, 10, 8), 'lamp', at=(0, 7.5, 1.95), scale=(0.2, 0.12, 0.41), cap_top=False, cap_bottom=False)


# --------------------------------------------------------------------- park lamp (small)
# post 4 m, the lantern round 4.2 m
def park_lamp(m, lod):
    s = seg(lod, 10, 6)
    m.no_ao.add('lampWarm')
    m.lathe([(0.17, 0), (0.17, 0.08), (0.12, 0.14), (0.1, 0.5), (0.075, 0.6)], s, 'iron', cap_top=False)
    m.cyl(0.06, 0.05, 3.25, seg(lod, 8, 5), (0, 0.6, 0), 'iron', caps=False)
    m.lathe([(0.05, 3.85), (0.09, 3.9), (0.11, 3.96), (0.06, 4.0)], s, 'iron')
    # the lantern: glass, four corner posts, a hat and a finial
    m.lathe([(0.12, 4.0), (0.2, 4.38), (0.0, 4.4)], seg(lod, 8, 6), 'lampWarm', smooth=False)
    if lod == 0:
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            m.tube([(math.cos(a) * 0.125, 4.0, math.sin(a) * 0.125), (math.cos(a) * 0.205, 4.39, math.sin(a) * 0.205)], 0.014, 4, 'iron', smooth=False)
    m.lathe([(0.25, 4.38), (0.27, 4.42), (0.08, 4.58), (0.0, 4.6)], seg(lod, 8, 6), 'iron', smooth=False)
    m.sphere(0.035, (0, 4.64, 0), 'iron', seg=6, rings=3)


# --------------------------------------------------------------------- traffic light
# pole 6.2 m; the mast arm out to 4.2 m at 5.9 m; the head over the road at (0, 5.4, 4.0)
# (1.0 m tall, the bulbs 0.3 m apart at z 4.17) and the one on the post at (0, 2.9, 0.22)
def signal_head(m, lod, x, y, z, w, h, d, plate=None):
    m.box(w, h, d, (x, y, z), 'housing', bevel=seg(lod, 0.025, 0))
    if plate:
        pw, ph = plate
        m.box(pw, ph, 0.03, (x, y, z - d / 2 - 0.02), 'yellow', bevel=seg(lod, 0.012, 0))
        if lod == 0:
            m.box(pw - 0.08, ph - 0.08, 0.012, (x, y, z - d / 2 - 0.042), 'housing')
    for k in (-1, 0, 1):
        cy = y + k * 0.3
        fz = z + d / 2
        if lod:
            # the light level: a flat lens and a flat visor tilted over it
            m.quad([(x - 0.1, cy - 0.1, fz + 0.002), (x + 0.1, cy - 0.1, fz + 0.002), (x + 0.1, cy + 0.1, fz + 0.002), (x - 0.1, cy + 0.1, fz + 0.002)], 'lens')
            m.box(0.24, 0.015, 0.17, (x, cy + 0.12, fz + 0.08), 'housing', rot=(0.25, 0, 0))
            continue
        m.cyl(0.105, 0.105, 0.012, 8, (x, cy, fz), 'lens', rot=(math.pi / 2, 0, 0), caps=False)
        m.quad([(x - 0.1, cy - 0.1, fz + 0.004), (x + 0.1, cy - 0.1, fz + 0.004), (x + 0.1, cy + 0.1, fz + 0.004), (x - 0.1, cy + 0.1, fz + 0.004)], 'lens')
        # the visor: an open hood over the top half of each lens
        hood = []
        n = 4
        for i in range(n + 1):
            a = math.pi * i / n
            hood.append((math.cos(a) * 0.13, math.sin(a) * 0.13))
        verts = []
        shells = []
        for rr in (1.0, 0.88):          # the outside and the inside of the hood
            rings = []
            for depth in (0.0, seg(lod, 0.2, 0.17)):
                ring = [m.bm.verts.new((x + hx * rr, cy + hy * rr - 0.01, fz + depth)) for (hx, hy) in hood]
                rings.append(ring)
                verts.extend(ring)
            shells.append(rings)
        o, i_ = shells
        for i in range(n):
            m.bm.faces.new((o[0][i], o[0][i + 1], o[1][i + 1], o[1][i]))
            m.bm.faces.new((i_[1][i], i_[1][i + 1], i_[0][i + 1], i_[0][i]))
            m.bm.faces.new((o[1][i], o[1][i + 1], i_[1][i + 1], i_[1][i]))
        m._take(verts, 'housing', True)


def traffic_light(m, lod):
    s = seg(lod, 10, 6)
    if lod == 0:
        m.lathe([(0.2, 0), (0.2, 0.05), (0.16, 0.1), (0.14, 0.4), (0.12, 0.48)], s, 'pole', cap_top=False)
    else:
        m.lathe([(0.18, 0), (0.13, 0.12), (0.12, 0.48)], s, 'pole', cap_top=False, cap_bottom=False)
    m.cyl(0.12, 0.1, 5.9, s, (0, 0.48, 0), 'pole', caps=False)
    m.lathe([(0.1, 6.38), (0.12, 6.4), (0.06, 6.48), (0.0, 6.5)], s, 'pole', cap_bottom=False)
    # the mast arm, tapering, with a diagonal tie-rod
    m.tube([(0, 5.9, 0.05), (0, 5.92, 2.2), (0, 5.94, 4.25)], [0.075, 0.062, 0.045], seg(lod, 6, 4), 'pole')
    if lod == 0:
        m.tube([(0, 5.1, 0.08), (0, 5.88, 2.4)], 0.02, 4, 'pole')
        m.box(0.25, 0.16, 0.2, (0, 5.9, 0.06), 'pole', bevel=0.02)            # the clamp on the pole
        # a street-name blade on the arm
        m.box(0.02, 0.24, 1.3, (0, 6.12, 1.6), 'white')
        m.box(0.03, 0.19, 1.25, (0, 6.12, 1.6), 'green')
        m.box(0.04, 0.03, 0.04, (0, 5.96, 1.1), 'pole')
        m.box(0.04, 0.03, 0.04, (0, 5.96, 2.1), 'pole')
    # the head over the road, hung from the arm
    m.box(0.06, 0.18, 0.06, (0, 5.98, 4.0), 'pole')
    signal_head(m, lod, 0, 5.4, 4.0, 0.36, 1.0, 0.3, plate=(0.56, 1.18))
    # the head on the post, on a bracket
    m.box(0.08, 0.08, 0.14, (0, 3.25, 0.12), 'pole')
    m.box(0.08, 0.08, 0.14, (0, 2.55, 0.12), 'pole')
    signal_head(m, lod, 0, 2.9, 0.22, 0.32, 0.92, 0.26)
    if lod == 0:
        # the push-button box for people crossing
        m.box(0.12, 0.2, 0.08, (0.0, 1.15, -0.15), 'yellow', bevel=0.015)
        m.cyl(0.025, 0.025, 0.02, 8, (0.0, 1.17, -0.19), 'housing', rot=(-math.pi / 2, 0, 0))


# --------------------------------------------------------------------- bus shelter
# roof 3.4 x 1.4 m at 2.5 m; the glass back 3.2 x 2.0 m at z -0.65 (0.4 to 2.4 m up)
def bus_shelter(m, lod, glass=True):
    m.no_ao.add('ad')
    m.no_ao.add('glass')
    # the roof: a shallow slope to the back, with a fascia
    m.box(3.5, 0.06, 1.5, (0, 2.52, 0.02), 'galv', rot=(-0.06, 0, 0), bevel=seg(lod, 0.02, 0))
    m.box(3.52, 0.16, 0.05, (0, 2.5, 0.78), 'pole', bevel=seg(lod, 0.01, 0))
    if lod == 0:
        m.box(3.4, 0.03, 1.3, (0, 2.45, 0.02), 'lamp', rot=(-0.06, 0, 0))     # the light strip under the roof
        m.no_ao.add('lamp')
    # the posts
    for sx in (-1.6, 1.6):
        m.cyl(0.05, 0.05, 2.5, seg(lod, 8, 5), (sx, 0, -0.6), 'pole', caps=False)
        if lod == 0:
            m.cyl(0.04, 0.04, 2.45, 8, (sx, 0, 0.55), 'pole', caps=False)
            m.box(0.12, 0.02, 0.12, (sx, 0.01, 0.55), 'pole')
        m.box(0.14, 0.02, 0.14, (sx, 0.01, -0.6), 'pole')
    # the frame round the glass back (top and bottom rails) and the glass
    m.box(3.2, 0.06, 0.05, (0, 0.42, -0.65), 'pole')
    m.box(3.2, 0.06, 0.05, (0, 2.38, -0.65), 'pole')
    if lod == 0:
        m.box(0.04, 1.9, 0.05, (0.0, 1.4, -0.65), 'pole')
    if glass:
        m.box(3.16, 1.92, 0.02, (0, 1.4, -0.65), 'glass')
        # a side wing of glass at the far end
        if lod == 0:
            m.box(0.02, 1.6, 0.9, (-1.6, 1.4, -0.15), 'glass')
    if lod == 0:
        m.box(0.04, 0.05, 1.0, (-1.6, 0.6, -0.12), 'pole')
        m.box(0.04, 0.05, 1.0, (-1.6, 2.2, -0.12), 'pole')
    # the lit advertising panel and its frame
    m.box(1.2, 1.9, 0.12, (1.1, 1.3, -0.62), 'pole', bevel=seg(lod, 0.015, 0))
    m.box(1.06, 1.74, 0.13, (1.1, 1.32, -0.62), 'ad')
    # the bench: slats on two brackets
    for k in range(seg(lod, 3, 1)):
        if lod:
            m.box(2.0, 0.05, 0.38, (-0.4, 0.5, -0.4), 'wood')
        else:
            m.box(2.0, 0.04, 0.1, (-0.4, 0.5, -0.53 + k * 0.13), 'wood', bevel=0.008)
    for bx in (-1.25, 0.45):
        m.box(0.05, 0.46, 0.05, (bx, 0.23, -0.4), 'pole')
        m.box(0.05, 0.05, 0.4, (bx, 0.46, -0.42), 'pole')
    # the stop's sign on the front post
    m.box(0.06, 1.0, 0.06, (-1.5, 2.95, 0.7), 'pole')
    m.box(0.5, 0.36, 0.04, (-1.5, 3.2, 0.7), 'yellow', bevel=seg(lod, 0.01, 0))
    if lod == 0:
        m.box(0.36, 0.08, 0.045, (-1.5, 3.25, 0.7), 'housing')


# --------------------------------------------------------------------- phone box
def phone_box(m, lod):
    m.no_ao.update({'sign', 'glass'})
    m.box(0.96, 0.08, 0.96, (0, 0.04, 0), 'concrete')
    for sx in (-0.43, 0.43):
        for sz in (-0.43, 0.43):
            m.box(0.08, 2.2, 0.08, (sx, 1.18, sz), 'phoneBlue', bevel=seg(lod, 0.012, 0))
    # glass on three sides and the door
    for (w, d, at) in ((0.8, 0.02, (0, 1.25, -0.43)), (0.02, 0.8, (-0.43, 1.25, 0)), (0.02, 0.8, (0.43, 1.25, 0)), (0.8, 0.02, (0, 1.25, 0.43))):
        m.box(w, 1.7, d, at, 'glass')
    # rails and kick panels
    for y in ((0.25, 2.12) if lod else (0.25, 1.0, 2.12)):
        for (w, d, at) in ((0.8, 0.05, (0, y, -0.43)), (0.05, 0.8, (-0.43, y, 0)), (0.05, 0.8, (0.43, y, 0)), (0.8, 0.05, (0, y, 0.43))):
            m.box(w, 0.1 if y > 0.5 else 0.42, d, (at[0], y if y > 0.5 else 0.29, at[2]), 'phoneBlue')
    # the roof: a lit band and a cap
    m.box(0.92, 0.18, 0.92, (0, 2.32, 0), 'sign')
    m.box(1.0, 0.07, 1.0, (0, 2.44, 0), 'phoneBlue', bevel=seg(lod, 0.02, 0))
    if lod == 0:
        m.box(0.7, 0.04, 0.7, (0, 2.49, 0), 'phoneBlue', bevel=0.015)
        # the telephone on the back wall
        m.box(0.26, 0.4, 0.1, (0, 1.4, -0.36), 'boxGrey', bevel=0.02)
        m.box(0.06, 0.2, 0.06, (0.08, 1.42, -0.29), 'housing')


# --------------------------------------------------------------------- small things
def bollard(m, lod):
    m.no_ao.add('reflect')
    s = seg(lod, 10, 6)
    m.lathe([(0.09, 0), (0.085, 0.7), (0.08, 0.74)], s, 'woodDark', cap_bottom=False, cap_top=False)
    m.lathe([(0.083, 0.7), (0.083, 0.8)], s, 'reflect', cap_bottom=False, cap_top=False)
    m.lathe([(0.083, 0.8), (0.08, 0.84), (0.06, 0.88), (0.0, 0.9)], s, 'woodDark', cap_bottom=False)


def cone(m, lod):
    m.no_ao.add('reflect')
    s = seg(lod, 12, 8)
    m.box(0.42, 0.04, 0.42, (0, 0.02, 0), 'rubber', bevel=seg(lod, 0.015, 0))
    m.lathe([(0.17, 0.04), (0.12, 0.3)], s, 'orange', cap_bottom=False, cap_top=False)
    m.lathe([(0.12, 0.3), (0.095, 0.45)], s, 'reflect', cap_bottom=False, cap_top=False)
    m.lathe([(0.095, 0.45), (0.03, 0.7), (0.0, 0.7)], s, 'orange', cap_bottom=False)


def barrier(m, lod):
    m.no_ao.add('reflect')
    # two boards in red and white stripes on A-frame legs
    n = seg(lod, 8, 4)
    for row, y in enumerate((0.9, 0.6)):
        for k in range(n):
            w = 2.0 / n
            x = -1.0 + w * (k + 0.5)
            col = 'reflect' if (k + row) % 2 == 0 else 'red'
            m.box(w, 0.25, 0.06, (x, y, 0), col)
    for sx in (-0.9, 0.9):
        for sz in (-1, 1):
            m.box(0.06, 1.05, 0.06, (sx, 0.5, sz * 0.12), 'boxGrey', rot=(sz * 0.25, 0, 0))
        if lod == 0:
            m.box(0.08, 0.06, 0.55, (sx, 0.03, 0), 'rubber')


def mailbox(m, lod):
    m.box(0.5, 0.9, 0.45, (0, 0.75, 0), 'blue', bevel=seg(lod, 0.02, 0))
    m.lathe([(0.25, 0), (0.25, 0.45)], seg(lod, 12, 8), 'blue', at=(0, 1.2, -0.225), rot=(math.pi / 2, 0, 0))
    m.box(0.3, 0.035, 0.03, (0, 1.12, 0.235), 'housing')
    for sx in (-0.2, 0.2):
        for sz in (-0.17, 0.17):
            m.box(0.05, 0.3, 0.05, (sx, 0.15, sz), 'iron')
    if lod == 0:
        m.box(0.3, 0.2, 0.01, (0, 0.8, 0.228), 'white')


def hydrant(m, lod):
    s = seg(lod, 12, 8)
    m.lathe([(0.18, 0), (0.18, 0.06), (0.14, 0.08), (0.13, 0.55), (0.17, 0.58), (0.17, 0.64), (0.13, 0.66), (0.1, 0.76), (0.04, 0.8), (0.03, 0.86), (0, 0.86)], s, 'red')
    for sx in (-1, 1):
        m.cyl(0.055, 0.05, 0.12, seg(lod, 8, 6), (sx * 0.12, 0.42, 0), 'galv', rot=(0, 0, -sx * math.pi / 2))
        m.cyl(0.07, 0.07, 0.03, seg(lod, 6, 6), (sx * 0.24, 0.42, 0), 'galv', rot=(0, 0, -sx * math.pi / 2), smooth=False)
    m.cyl(0.075, 0.07, 0.1, s, (0, 0.38, 0.11), 'galv', rot=(math.pi / 2, 0, 0))
    m.cyl(0.09, 0.09, 0.03, seg(lod, 6, 6), (0, 0.38, 0.21), 'galv', rot=(math.pi / 2, 0, 0), smooth=False)


def bin_(m, lod):
    s = seg(lod, 14, 10)
    m.lathe([(0.27, 0), (0.29, 0.06), (0.3, 0.8), (0.32, 0.82), (0.32, 0.86)], s, 'binGreen', cap_top=False)
    m.lathe([(0.32, 0.86), (0.3, 0.9), (0.18, 0.93), (0.0, 0.94)], s, 'binGreen')
    m.lathe([(0.26, 0.84), (0.26, 0.86)], s, 'housing', cap_bottom=False)   # dark gap under the lid
    if lod == 0:
        for k in range(6):
            a = k * math.pi / 3
            m.box(0.05, 0.7, 0.02, (math.cos(a) * 0.305, 0.43, math.sin(a) * 0.305), 'binGreen', rot=(0, -a + math.pi / 2, 0))
        m.box(0.2, 0.08, 0.02, (0, 0.88, 0.305), 'housing')


def bench(m, lod):
    n = seg(lod, 3, 2)
    for k in range(n):
        m.box(1.8, 0.04, 0.12 if lod == 0 else 0.18, (0, 0.45, -0.12 + k * (0.14 if lod == 0 else 0.2)), 'wood', bevel=seg(lod, 0.008, 0))
    for k in range(2):
        m.box(1.8, 0.11, 0.035, (0, 0.62 + k * 0.16, -0.22 - k * 0.025), 'wood', rot=(-0.15, 0, 0), bevel=seg(lod, 0.008, 0))
    for sx in (-0.8, 0.8):
        # cast-iron ends: a leg front and back, the seat bearer, the back upright, an arm
        m.box(0.05, 0.45, 0.06, (sx, 0.22, 0.12), 'iron', rot=(0.12, 0, 0))
        m.box(0.05, 0.45, 0.06, (sx, 0.22, -0.2), 'iron', rot=(-0.12, 0, 0))
        m.box(0.05, 0.05, 0.42, (sx, 0.42, -0.02), 'iron')
        m.box(0.05, 0.5, 0.05, (sx, 0.68, -0.24), 'iron', rot=(-0.15, 0, 0))
        if lod == 0:
            m.tube([(sx, 0.43, 0.18), (sx, 0.62, 0.16), (sx, 0.66, 0.0), (sx, 0.64, -0.2)], 0.022, 5, 'iron')


# --------------------------------------------------------------------- billboard
# two posts 6 m (x +-3), the board 9.6 x 3.8 m round 7.5 m (its face at z 0.2; the
# poster itself is drawn by the signs at z 0.35), a catwalk at 5.5 m
def billboard(m, lod):
    m.no_ao.add('lamp')
    for sx in (-3, 3):
        # I-section posts
        m.box(0.3, 6.0, 0.04, (sx, 3.0, -0.13), 'galv')
        m.box(0.3, 6.0, 0.04, (sx, 3.0, 0.13), 'galv')
        m.box(0.04, 6.0, 0.26, (sx, 3.0, 0), 'galv')
        m.box(0.7, 0.3, 0.7, (sx, 0.15, 0), 'concrete', bevel=seg(lod, 0.03, 0))
    # the board's back and its frame
    m.box(9.6, 3.8, 0.3, (0, 7.5, -0.05), 'pole')
    m.box(9.8, 0.14, 0.42, (0, 9.42, 0.0), 'galv')
    m.box(9.8, 0.14, 0.42, (0, 5.58, 0.0), 'galv')
    m.box(0.14, 4.0, 0.42, (-4.88, 7.5, 0.0), 'galv')
    m.box(0.14, 4.0, 0.42, (4.88, 7.5, 0.0), 'galv')
    if lod == 0:
        for x in (-1.6, 1.6):
            m.box(0.08, 3.6, 0.12, (x, 7.5, -0.26), 'galv')     # stiffeners on the back
        for x in (-4.4, -2, 0.4, 2.8):
            m.box(0.06, 0.06, 4.0, (x + 0.6, 7.5, -0.26), 'galv', rot=(0, 0, 0.9))
    # the catwalk with its rail
    m.box(9.2, 0.05, 0.8, (0, 5.5, 0.55), 'galv')
    m.box(9.2, 0.04, 0.04, (0, 6.5, 0.93), 'galv')
    if lod == 0:
        m.box(9.2, 0.03, 0.03, (0, 6.0, 0.93), 'galv')
        for x in (-4.4, -2.2, 0, 2.2, 4.4):
            m.box(0.04, 1.0, 0.04, (x, 6.0, 0.93), 'galv')
            m.box(0.04, 0.04, 0.7, (x, 5.45, 0.55), 'galv')
    # three lamps on arms lighting the face from below
    for x in (-3.2, 0, 3.2):
        m.tube([(x, 5.55, 0.9), (x, 5.75, 1.25)], 0.03, seg(lod, 5, 4), 'galv')
        m.box(0.5, 0.1, 0.22, (x, 5.8, 1.3), 'pole', rot=(0.6, 0, 0), bevel=seg(lod, 0.015, 0))
        m.box(0.42, 0.02, 0.16, (x, 5.86, 1.25), 'lamp', rot=(0.6 + math.pi, 0, 0))


# --------------------------------------------------------------------- airfields
# a windsock: a 6 m mast in red and white, the sock (orange and white bands) hanging out
# along +x from a ring at the top, half full of wind
def windsock(m, lod):
    s = seg(lod, 8, 5)
    m.box(0.5, 0.2, 0.5, (0, 0.1, 0), 'concrete', bevel=seg(lod, 0.02, 0))
    for k in range(6 if lod == 0 else 1):
        y0, y1 = (k, k + 1) if lod == 0 else (0, 6)
        m.cyl(0.06, 0.06, y1 - y0, s, (0, 0.2 + y0 * 0.95, 0), 'red' if k % 2 == 0 else 'white', caps=False)
    m.cyl(0.08, 0.08, 0.12, s, (0, 5.9, 0), 'galv')
    m.tube([(0, 6.0, 0), (0.25, 6.0, 0)], 0.025, 4, 'galv')
    n = 5
    ring_n = seg(lod, 10, 6)
    rings = []
    for i in range(n + 1):
        t = i / n
        x = 0.3 + 2.4 * t
        r = 0.32 - 0.16 * t
        y = 6.0 - 0.55 * t * t        # it droops towards the tip
        rings.append((x, y, r))
    for i in range(n):
        (x0, y0, r0), (x1, y1, r1) = rings[i], rings[i + 1]
        mk = lambda x, y, r: [m.bm.verts.new((x, y + math.sin(2 * math.pi * k / ring_n) * r, math.cos(2 * math.pi * k / ring_n) * r)) for k in range(ring_n)]
        a_ring, b_ring = mk(x0, y0, r0), mk(x1, y1, r1)
        a_in, b_in = mk(x0, y0, r0 * 0.96), mk(x1, y1, r1 * 0.96)
        for k in range(ring_n):
            k2 = (k + 1) % ring_n
            m.bm.faces.new((a_ring[k], b_ring[k], b_ring[k2], a_ring[k2]))         # outside
            m.bm.faces.new((a_in[k2], b_in[k2], b_in[k], a_in[k]))                 # inside
        verts = a_ring + b_ring + a_in + b_in
        m._take(verts, 'orange' if i % 2 == 0 else 'white', True)
    # the hoop that holds the mouth open
    hoop = [(0.3, 6.0 + math.sin(2 * math.pi * k / ring_n) * 0.33, math.cos(2 * math.pi * k / ring_n) * 0.33) for k in range(ring_n + 1)]
    m.tube(hoop, 0.015, 3, 'galv', caps=False)


# a runway edge light: a frangible stem on a small base, a glass dome that glows
def runway_light(m, lod):
    m.no_ao.add('lamp')
    s = seg(lod, 8, 6)
    m.cyl(0.11, 0.1, 0.06, s, (0, 0, 0), 'boxGrey')
    m.cyl(0.03, 0.03, 0.26, seg(lod, 6, 4), (0, 0.06, 0), 'yellow', caps=False)
    m.cyl(0.06, 0.06, 0.05, s, (0, 0.32, 0), 'boxGrey')
    m.sphere(0.06, (0, 0.37, 0), 'lamp', seg=s, rings=seg(lod, 3, 2), half=True, scale=(1, 1.3, 1))


MODELS = {
    'lamp': street_lamp, 'parklamp': park_lamp, 'tlight': traffic_light,
    'busstop': bus_shelter, 'busstop_bare': lambda m, lod: bus_shelter(m, lod, glass=False),
    'phone': phone_box, 'bollard': bollard, 'cone': cone, 'barrier': barrier, 'mailbox': mailbox,
    'hydrant': hydrant, 'bin': bin_, 'bench': bench, 'billboard': billboard,
    'windsock': windsock, 'rlight': runway_light,
}


def main():
    out = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else sys.argv[-1]
    lib.reset()
    report = []
    for i, (name, fn) in enumerate(MODELS.items()):
        for lod in (0, 1):
            m = Model(f'{name}_l{lod}', pal)
            fn(m, lod)
            t = m.tris()
            m.finish(ground=True, ao_dist=1.0 if name not in ('billboard',) else 2.0, seed=i * 2 + lod)
            report.append((name, lod, t))
    lib.export(os.path.abspath(out))
    for name, lod, t in report:
        print(f'{name:14s} lod{lod} {t:5d} triangles')


if __name__ == '__main__':
    main()
