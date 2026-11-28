# The building kit's second file: Miami Art Deco details, more balconies, shop fronts and
# awnings, entrance canopies, rooftop plant, the Florida Keys' stilt houses, docks and boat
# lifts, the Everglades' fishing shacks and airboat docks. Each piece at two levels of detail
# (".L0" near, ".L1" further), written to web/models/buildings/kit2.glb. Original designs, made
# from boxes, profiles and cylinders in this script (nothing copied or traced); the occlusion is
# baked into the vertex colours as in make_kit.py (kit_lib.py: kit space, colour layers).
#
#   /tmp/bpyenv/bin/python web/tools/blender/buildings/make_kit2.py [out.glb]
#   node web/tools/blender/buildings/pack_kit.mjs web/models/buildings/kit2.glb      (then: makes the file small)
#
# The game knows the pieces by name (web/src/world/kit/names.js, after the first file's).
# How the game scales a piece is said over each builder: 'x' stretched along the wall to a
# width, 'xyz' a unit box (or a modelled size) stretched, 'none' as modelled, in metres.

import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
from kit_lib import Piece, build_object, clear_scene, kit_material  # noqa: E402

OUT = sys.argv[-1] if sys.argv[-1].endswith('.glb') else os.path.join(HERE, '..', '..', '..', 'models', 'buildings', 'kit2.glb')

pieces = []      # (Piece, wall)


def add(p, wall=True):
    pieces.append((p, wall))
    return p


# ------------------------------------------------------------------ helpers
def ext_x(p, prof, x0, x1, m, caps=True):
    """A closed profile in the (z, y) plane extruded along x from x0 to x1, whichever way round it was written."""
    a = sum(prof[k][0] * prof[(k + 1) % len(prof)][1] - prof[(k + 1) % len(prof)][0] * prof[k][1] for k in range(len(prof)))
    if a > 0: prof = list(reversed(prof))       # (kit_lib's extrude_x wants it clockwise with z to the right)
    p.extrude_x(prof, x0, x1, m, caps=caps)


def prism(p, outline, y0, y1, m, top=None, bottom=None):
    """Walls along a plan outline (x, z), from y0 to y1, with a top and a bottom (the outline runs with its outside on the right)."""
    for k in range(len(outline) - 1):
        (xa, za), (xb, zb) = outline[k], outline[k + 1]
        p.quad((xa, y0, za), (xb, y0, zb), (xb, y1, zb), (xa, y1, za), m)
    if top: p.poly([(x, y1, z) for (x, z) in reversed(outline)], top)
    if bottom: p.poly([(x, y0, z) for (x, z) in outline], bottom)


def plate2(p, a, b, c, d, m, m2=None):
    """A thin sheet seen from both sides (canvas, glass, flat bars)."""
    p.quad(a, b, c, d, m)
    p.quad(b, a, d, c, m2 or m)


def squircle(x0, x1, D, seg, n=4.0):
    """A plan outline from the wall at x0 round a rounded front D out and back to the wall at x1 (n: 2 an ellipse, higher a squarer one)."""
    out = []
    cx, hw = (x0 + x1) / 2, (x1 - x0) / 2
    for k in range(seg + 1):
        s = math.pi * k / seg
        c, sn = math.cos(s), math.sin(s)
        x = cx - hw * math.copysign(abs(c) ** (2 / n), c)
        z = D * abs(sn) ** (2 / n)
        out.append((x, z))
    out[0] = (x0, 0.0); out[-1] = (x1, 0.0)
    return out


def offset_in(outline, d):
    """The outline moved d inwards (towards the middle of the wall line): a parapet's inner face."""
    cx = (outline[0][0] + outline[-1][0]) / 2
    res = []
    for (x, z) in outline:
        dx, dz = x - cx, z
        L = math.hypot(dx * 0.5, dz) or 1
        res.append((x - dx / max(abs(dx), 1e-6) * min(abs(dx), d) if abs(dx) > 1e-6 else x, max(0.0, z - d * dz / L)))
    return res


def band_along(p, outline, y0, y1, out, m, sides=True):
    """A raised band following an outline's face (the Art Deco speed lines), standing `out` proud of it (sides: its top and foot too)."""
    pts = []
    n = len(outline)
    for k in range(n):
        a = outline[max(0, k - 1)]; b = outline[min(n - 1, k + 1)]
        tx, tz = b[0] - a[0], b[1] - a[1]
        L = math.hypot(tx, tz) or 1
        nx, nz = tz / L, -tx / L       # (the outside: right of the direction)
        pts.append((outline[k][0] + nx * out, outline[k][1] + nz * out))
    for k in range(n - 1):
        (xa, za), (xb, zb) = pts[k], pts[k + 1]
        (xa0, za0), (xb0, zb0) = outline[k], outline[k + 1]
        p.quad((xa, y0, za), (xb, y0, zb), (xb, y1, zb), (xa, y1, za), m)
        if sides:
            p.quad((xa, y1, za), (xb, y1, zb), (xb0, y1, zb0), (xa0, y1, za0), m)
            p.quad((xa0, y0, za0), (xb0, y0, zb0), (xb, y0, zb), (xa, y0, za), m)


def flatbar(p, x0, z0, x1, z1, y0, y1, m):
    """A flat bar standing up, both faces (balusters)."""
    plate2(p, (x0, y0, z0), (x1, y0, z1), (x1, y1, z1), (x0, y1, z0), m)


def hcyl(p, a, b, r, m, sides=8):
    """A horizontal round bar (a float drum, a handrail) from a to b of radius r."""
    p.beam(a, b, r * 2 / math.sqrt(2), m, sides=sides)


def cleat(p, x, y, z, along_x=True):
    """A dock cleat: a base and two horns."""
    if along_x:
        p.box(x, y, z, 0.22, 0.05, 0.08, 'iron', skip=('bottom',))
        p.box(x, y + 0.05, z, 0.34, 0.04, 0.05, 'iron', skip=('bottom',))
    else:
        p.box(x, y, z, 0.08, 0.05, 0.22, 'iron', skip=('bottom',))
        p.box(x, y + 0.05, z, 0.05, 0.04, 0.34, 'iron', skip=('bottom',))


# ================================================================== Art Deco details (Miami Beach)
def deco_eyebrow(lod):
    # a thin concrete eyebrow ledge over a window (x: width), its front corners rounded, a drip strip under it
    p = Piece('decoEyebrow.L%d' % lod)
    D = 0.38
    seg = 3 if lod == 0 else 1
    out = [(-0.5, 0.0)]
    r = 0.16
    for k in range(seg + 1):
        a = math.pi / 2 * k / seg
        out.append((-0.5 + r - r * math.cos(a), D - r + r * math.sin(a)))
    for k in range(seg + 1):
        a = math.pi / 2 * k / seg
        out.append((0.5 - r + r * math.sin(a), D - r + r * math.cos(a)))
    out.append((0.5, 0.0))
    prism(p, out, 0.0, 0.07, 'render', top='render', bottom='render')
    if lod == 0:
        p.box(0, -0.035, D - 0.06, 0.92, 0.035, 0.03, 'render', skip=('back', 'top'))      # the drip strip under the front
    return add(p)


def deco_fin(lod):
    # a vertical fin (pylon) between bays (y: modelled 10 m tall, the game scales it to the wall): a stepped top, a groove
    p = Piece('decoFin.L%d' % lod)
    D, t = 0.55, 0.16
    if lod == 0:
        prof = [(0.0, 0.0), (D, 0.0), (D, 9.1), (D - 0.14, 9.1), (D - 0.14, 9.5), (D - 0.28, 9.5), (D - 0.28, 9.85), (0.0, 9.85)]
        ext_x(p, prof, -t / 2, t / 2, 'render')
        # a groove down the front (two strips standing proud each side of it) and a base block
        for x in (-t / 2 + 0.025, t / 2 - 0.025):
            p.box(x, 0.4, D + 0.01, 0.03, 8.5, 0.02, 'trim', skip=('back',))
        p.box(0, 0.0, D / 2 + 0.02, t + 0.08, 0.4, D + 0.04, 'render', skip=('back', 'bottom'))
    else:
        ext_x(p, [(0.0, 0.0), (D, 0.0), (D, 9.1), (D - 0.28, 9.5), (0.0, 9.85)], -t / 2, t / 2, 'render')
    return add(p)


def deco_porthole(lod):
    # a round porthole window (none, 0.84 m across): a moulded ring, a reveal, the glass; the origin at its middle
    p = Piece('decoPorthole.L%d' % lod)
    seg = 12 if lod == 0 else 8
    ro, ri, d = 0.42, 0.3, 0.08
    for k in range(seg):
        a0, a1 = k / seg * math.tau, (k + 1) / seg * math.tau
        c0, s0, c1, s1 = math.cos(a0), math.sin(a0), math.cos(a1), math.sin(a1)
        p.quad((ri * c0, ri * s0, d), (ro * c0, ro * s0, d), (ro * c1, ro * s1, d), (ri * c1, ri * s1, d), 'trim')       # the ring's face
        p.quad((ro * c0, ro * s0, d), (ro * c0, ro * s0, 0.0), (ro * c1, ro * s1, 0.0), (ro * c1, ro * s1, d), 'trim')   # its outer edge
        p.quad((ri * c1, ri * s1, d), (ri * c1, ri * s1, 0.01), (ri * c0, ri * s0, 0.01), (ri * c0, ri * s0, d), 'trim')  # the reveal
    p.poly([(ri * math.cos(k / seg * math.tau), ri * math.sin(k / seg * math.tau), 0.012) for k in range(seg)], 'glass')
    if lod == 0:
        p.box(0, -ri, 0.03, 0.035, 2 * ri, 0.03, 'trim', skip=('back',))       # a glazing bar across it
    return add(p)


def deco_crown(lod):
    # the stepped crown over the middle of an Art Deco front (none, 4.6 m wide, 2.8 m over the roof line):
    # three tiers, flutes up the middle one, a cap on each, a flagpole
    p = Piece('decoCrown.L%d' % lod)
    z0 = -0.25
    for (hw, h, z1) in ((2.3, 1.1, 0.04), (1.5, 1.9, 0.09), (0.8, 2.8, 0.14)):      # (each tier a little in front of the one behind: no faces in one plane)
        p.box(0, 0.0, (z0 + z1) / 2, 2 * hw, h, z1 - z0, 'render', skip=('bottom',))
        if lod == 0:
            p.box(0, h, (z0 + z1) / 2 + 0.02, 2 * hw + 0.08, 0.06, z1 - z0 + 0.08, 'trim', skip=('bottom',))
            p.box(0, h - 0.06, z1 + 0.02, 2 * hw + 0.04, 0.035, 0.04, 'trim', skip=('back',))
    if lod == 0:
        for x in (-0.45, -0.15, 0.15, 0.45):
            p.box(x, 0.3, 0.14 + 0.025, 0.09, 2.2, 0.05, 'trim', skip=('back',))
        for x in (-1.15, 1.15):
            p.box(x, 0.25, 0.09 + 0.02, 0.5, 0.06, 0.04, 'trim', skip=('back',))
            p.box(x, 0.4, 0.09 + 0.02, 0.5, 0.06, 0.04, 'trim', skip=('back',))
        p.beam((0, 2.86, -0.08), (0, 5.0, -0.08), 0.05, 'steel', sides=6)
        p.cylinder(0, 5.0, -0.08, 0.05, 0.06, 'gold', seg=6)
    else:
        p.beam((0, 2.8, -0.08), (0, 5.0, -0.08), 0.06, 'steel', sides=3)
    return add(p)


def deco_stripe(lod):
    # racing stripes (x: width): three raised bands under a parapet or between floors, in the accent colour
    p = Piece('decoStripe.L%d' % lod)
    for k in range(3):
        y = k * 0.14
        p.box(0, y, 0.015, 1.0, 0.06, 0.03, 'trim', skip=('back',) if lod == 0 else ('back', 'left', 'right'))
    return add(p)


def deco_tower_top(lod):
    # the top of an Art Deco corner tower (none, about 6 m): stepped tiers with ribs, a lit lantern, a finial
    p = Piece('decoTowerTop.L%d' % lod)
    y = 0.0
    for (w, h) in ((2.6, 0.6), (2.1, 0.9), (1.6, 0.8)):
        p.box(0, y, 0, w, h, w, 'render', skip=('bottom', 'top') if lod == 0 else ('bottom',))      # (the near level's cap closes the top)
        if lod == 0:
            p.box(0, y + h - 0.06, 0, w + 0.08, 0.06, w + 0.08, 'trim', skip=('bottom',))
            for s in (-1, 1):
                for t in (-0.25, 0.25):
                    p.box(t * w, y, s * (w / 2 + 0.02), 0.08, h - 0.06, 0.04, 'trim', skip=('back',) if s > 0 else ('front',))
                    p.box(s * (w / 2 + 0.02), y, t * w, 0.04, h - 0.06, 0.08, 'trim', skip=('left',) if s > 0 else ('right',))
        y += h
    seg = 12 if lod == 0 else 6
    p.cylinder(0, y, 0, 0.6, 0.9, 'lamp', seg=seg, top=False)
    if lod == 0:
        for k in range(8):
            a = k / 8 * math.tau
            p.box(0.62 * math.cos(a), y, 0.62 * math.sin(a), 0.06, 0.9, 0.06, 'trim')
        p.cylinder(0, y + 0.9, 0, 0.75, 0.1, 'trim', seg=seg)
    p.cone(0, y + 0.9 + (0.1 if lod == 0 else 0), 0, 0.7, 1.1, 'trim', seg=seg)
    p.beam((0, y + 1.8, 0), (0, y + 3.3, 0), 0.06, 'gold', sides=4 if lod else 6)
    if lod == 0:
        p.cylinder(0, y + 2.4, 0, 0.12, 0.12, 'gold', seg=6, bottom=True)
    return add(p, wall=False)


# ================================================================== balconies (x: width; the foot at the window's sill)
def balcony_curved(lod):
    # an Art Deco balcony: a rounded (squircle) front, a rendered parapet with three speed lines
    p = Piece('balconyCurved.L%d' % lod)
    D = 1.0
    seg = 8 if lod == 0 else 5
    out = squircle(-0.5, 0.5, D, seg)
    prism(p, out, -0.18, 1.0, 'render', top=None, bottom='concrete')
    if lod == 0:
        inner = offset_in(out, 0.06)
        # the parapet's inner face and its top (between the outer and the inner line)
        for k in range(len(inner) - 1):
            (xa, za), (xb, zb) = inner[k], inner[k + 1]
            p.quad((xb, 0.0, zb), (xa, 0.0, za), (xa, 1.0, za), (xb, 1.0, zb), 'render')
            (oa, ob) = out[k], out[k + 1]
            p.quad((oa[0], 1.0, oa[1]), (ob[0], 1.0, ob[1]), (xb, 1.0, zb), (xa, 1.0, za), 'render')
        p.poly([(x, 0.0, z) for (x, z) in reversed(inner)], 'concrete')
        for y in (0.3, 0.5, 0.7):
            band_along(p, out[1:-1], y, y + 0.05, 0.015, 'trim', sides=False)
    else:
        p.poly([(x, 1.0, z) for (x, z) in reversed(out)], 'render')
    return add(p)


def balcony_box(lod):
    # a modern glass box: a floor slab, side fins and a roof slab of concrete, glass on the front, a downlight
    p = Piece('balconyBox.L%d' % lod)
    D, H = 1.2, 2.65
    p.box(0, -0.2, D / 2, 1.0, 0.2, D, 'concrete', skip=('back',))
    p.box(0, H - 0.15, D / 2, 1.0, 0.15, D, 'concrete', skip=('back',))
    for s in (-1, 1):
        p.box(s * 0.475, 0.0, D / 2, 0.05, H - 0.15, D, 'render', skip=('back', 'top', 'bottom'))
    plate2(p, (-0.45, 0.02, D - 0.06), (0.45, 0.02, D - 0.06), (0.45, 1.08, D - 0.06), (-0.45, 1.08, D - 0.06), 'glass')
    if lod == 0:
        p.box(0, 1.08, D - 0.06, 0.9, 0.04, 0.05, 'steel')
        p.box(0, 0.0, D - 0.06, 0.9, 0.04, 0.05, 'steel')
        for x in (-0.2, 0.2):
            p.box(x, 0.04, D - 0.06, 0.012, 1.04, 0.06, 'steel')
        p.quad((-0.08, H - 0.152, D * 0.6), (0.08, H - 0.152, D * 0.6), (0.08, H - 0.152, D * 0.4), (-0.08, H - 0.152, D * 0.4), 'lamp')
        p.box(0, -0.24, D - 0.03, 1.0, 0.04, 0.03, 'concrete', skip=('back', 'top'))
    return add(p)


def balcony_iron(lod):
    # a Spanish wrought-iron balcony: a moulded stone slab on two corbels, an iron rail with a band of scrolls, finials
    p = Piece('balconyIron.L%d' % lod)
    D, y1 = 0.62, 1.0
    p.box(0, -0.12, D / 2, 1.0, 0.12, D, 'stone', skip=('back',))
    if lod == 0:
        p.box(0, -0.17, D / 2 - 0.03, 0.96, 0.05, D - 0.06, 'stone', skip=('back', 'top'))
        for x in (-0.36, 0.36):
            for k, (w, h, dz) in enumerate(((0.16, 0.14, 0.4), (0.11, 0.14, 0.22))):
                p.box(x, -0.17 - (k + 1) * h, dz / 2, w, h, dz, 'stone', skip=('back', 'top'))
    zf = D - 0.04
    rails = [(-0.48, zf, 0.48, zf), (-0.48, 0.0, -0.48, zf), (0.48, 0.0, 0.48, zf)]
    for (x0, z0, x1, z1) in rails:
        p.beam((x0, y1, z0), (x1, y1, z1), 0.04, 'iron', sides=3)
        p.beam((x0, 0.06, z0), (x1, 0.06, z1), 0.03, 'iron', sides=3)
    if lod == 0:
        p.beam((-0.48, 0.8, zf), (0.48, 0.8, zf), 0.02, 'iron', sides=3)
        n = 8
        for k in range(n + 1):
            x = -0.48 + k * 0.96 / n
            flatbar(p, x - 0.007, zf, x + 0.007, zf, 0.06, 0.8, 'iron')
            if k < n:
                # the band of scrolls between the two upper rails: a zigzag of flat bars, a diamond a bay
                xn = x + 0.96 / n
                plate2(p, (x, 0.8, zf), (xn, 0.99, zf), (xn, 0.975, zf), (x, 0.785, zf), 'iron')
                plate2(p, (x, 0.99, zf), (xn, 0.8, zf), (xn, 0.785, zf), (x, 0.975, zf), 'iron')
        for z in (0.2, 0.4):
            for x in (-0.48, 0.48):
                flatbar(p, x, z - 0.007, x, z + 0.007, 0.06, y1, 'iron')
        for x in (-0.48, 0.48):
            p.beam((x, 0.0, zf), (x, y1 + 0.05, zf), 0.04, 'iron')
            p.cone(x, y1 + 0.05, zf, 0.04, 0.12, 'iron', seg=5)
    else:
        for x in (-0.48, -0.16, 0.16, 0.48):
            p.beam((x, 0.0, zf), (x, y1, zf), 0.035, 'iron', sides=3)
    return add(p)


def balcony_juliet(lod):
    # a Juliet balcony (x: width): a stone ledge and an iron rail across the window, a medallion in the middle
    p = Piece('balconyJuliet.L%d' % lod)
    D, y1 = 0.24, 0.95
    p.box(0, -0.08, D / 2 + 0.01, 1.0, 0.08, D + 0.02, 'stone', skip=('back',))
    zf = D - 0.03
    for (x0, z0, x1, z1) in ((-0.48, zf, 0.48, zf), (-0.48, 0.0, -0.48, zf), (0.48, 0.0, 0.48, zf)):
        p.beam((x0, y1, z0), (x1, y1, z1), 0.035, 'iron', sides=3)
        if lod == 0: p.beam((x0, 0.08, z0), (x1, 0.08, z1), 0.025, 'iron', sides=3)
    if lod == 0:
        for k in range(12):
            x = -0.46 + k * 0.92 / 11
            if abs(x) < 0.12: continue
            flatbar(p, x - 0.006, zf, x + 0.006, zf, 0.08, y1, 'iron')
        n = 8
        ring = [(math.cos(k / n * math.tau), math.sin(k / n * math.tau)) for k in range(n)]
        R = lambda c, s, e: (c * (0.12 + e), 0.5 + s * (0.2 + e), zf)
        for k in range(n):
            (ca, sa), (cb, sb) = ring[k], ring[(k + 1) % n]
            plate2(p, R(ca, sa, 0.0), R(cb, sb, 0.0), R(cb, sb, 0.018), R(ca, sa, 0.018), 'iron')      # (a flat strip in the rail's plane)
        p.beam((0, 0.08, zf), (0, 0.3, zf), 0.015, 'iron', sides=3)
        p.beam((0, 0.7, zf), (0, y1, zf), 0.015, 'iron', sides=3)
    else:
        for x in (-0.24, 0.0, 0.24):
            p.beam((x, 0.0, zf), (x, y1, zf), 0.03, 'iron', sides=3)
    return add(p)


# ================================================================== shop fronts and awnings (x: width)
def awning_striped(lod):
    # a striped canvas awning (the size of the first kit's awning: 1.35 m out, from 0.55 down to 0.13 m, a valance
    # under the front) with a scalloped valance; the coloured stripes take the building's awning colour
    p = Piece('awningStriped.L%d' % lod)
    D, H0, drop, vd = 1.35, 0.55, 0.42, 0.12
    n = 12 if lod == 0 else 6
    yf = H0 - drop
    for k in range(n):
        x0, x1 = -0.5 + k / n, -0.5 + (k + 1) / n
        m = 'fabric' if k % 2 == 0 else 'fabricWhite'
        plate2(p, (x0, yf, D), (x1, yf, D), (x1, H0, 0.0), (x0, H0, 0.0), m, 'fabric')
        # the valance: a straight band, a scallop under it (a half disc on the near level, a point further out)
        plate2(p, (x0, yf - vd, D), (x1, yf - vd, D), (x1, yf, D), (x0, yf, D), m)
        if lod == 0:
            cx, r = (x0 + x1) / 2, (x1 - x0) / 2
            arc = [(cx + r * math.cos(math.pi + math.pi * j / 4), yf - vd + 0.09 * math.sin(math.pi + math.pi * j / 4)) for j in range(5)]
            p.poly([(x, y, D) for (x, y) in arc], m)
            p.poly([(x, y, D) for (x, y) in reversed(arc)], m)
        else:
            p.poly([(x0, yf - vd, D), ((x0 + x1) / 2, yf - vd - 0.08, D), (x1, yf - vd, D)], m)
            p.poly([(x1, yf - vd, D), ((x0 + x1) / 2, yf - vd - 0.08, D), (x0, yf - vd, D)], m)
    for x in (-0.5, 0.5):
        tri = [(x, H0, 0.0), (x, yf, D), (x, yf - vd, D)]
        p.poly(tri, 'fabric'); p.poly(list(reversed(tri)), 'fabric')
    if lod == 0:
        for x in (-0.47, 0.47):
            p.beam((x, yf - 0.02, D - 0.05), (x, H0 - 0.9, 0.0), 0.025, 'iron', sides=3)
        p.beam((-0.5, yf - 0.01, D - 0.02), (0.5, yf - 0.01, D - 0.02), 0.03, 'iron')
        p.beam((-0.5, H0 + 0.02, 0.03), (0.5, H0 + 0.02, 0.03), 0.05, 'iron')
    return add(p)


def awning_box(lod):
    # a box awning (x: width): a flat sloping top, a deep straight front, closed sides, a metal frame round the edges
    p = Piece('awningBox.L%d' % lod)
    D, H0, yt, yb = 1.1, 0.62, 0.5, 0.06
    plate2(p, (-0.5, yt, D), (0.5, yt, D), (0.5, H0, 0.0), (-0.5, H0, 0.0), 'fabric')
    plate2(p, (-0.5, yb, D), (0.5, yb, D), (0.5, yt, D), (-0.5, yt, D), 'fabric')
    for x in (-0.5, 0.5):
        side = [(x, yb, D), (x, yt, D), (x, H0, 0.0), (x, yb + 0.3, 0.0)]
        p.poly(side, 'fabric'); p.poly(list(reversed(side)), 'fabric')
    if lod == 0:
        for (a, b) in (((-0.5, yt, D), (0.5, yt, D)), ((-0.5, yb, D), (0.5, yb, D)), ((-0.5, H0, 0.02), (0.5, H0, 0.02)),
                       ((-0.5, yb, D), (-0.5, yt, D)), ((0.5, yb, D), (0.5, yt, D)), ((-0.5, yt, D), (-0.5, H0, 0.0)), ((0.5, yt, D), (0.5, H0, 0.0))):
            p.beam(a, b, 0.025, 'steel', sides=4)
        p.box(0, yt - 0.02, D + 0.005, 1.0, 0.05, 0.01, 'fabricWhite', skip=('back',))      # a white piping line under the top edge
    return add(p)


def canopy_rods(lod):
    # a metal canopy on tie rods (x: width): a thin deck with a fascia channel, a light strip under it, two rods to the wall
    p = Piece('canopyRods.L%d' % lod)
    D = 1.3
    p.box(0, 0.0, D / 2, 1.0, 0.07, D, 'galv', skip=('back',))
    p.box(0, -0.08, D - 0.03, 1.0, 0.2, 0.06, 'steel', skip=('back',))
    for x in (-0.35, 0.35):
        p.beam((x, 0.1, D - 0.08), (x, 1.15, 0.0), 0.025, 'steel', sides=4 if lod == 0 else 3)
    if lod == 0:
        p.quad((-0.45, -0.002, D * 0.75), (0.45, -0.002, D * 0.75), (0.45, -0.002, D * 0.68), (-0.45, -0.002, D * 0.68), 'lamp')
        for x in (-0.35, 0.35):
            p.box(x, 1.08, 0.02, 0.08, 0.16, 0.04, 'steel', skip=('back',))
        p.box(0, 0.07, 0.03, 1.0, 0.06, 0.06, 'steel', skip=('back', 'bottom'))
    return add(p)


def shutter_box(lod):
    # a roll-down shutter (x: width): the roller housing under the fascia, the guide channels down to the ground,
    # the bottom slats of the rolled-up shutter showing
    p = Piece('shutterBox.L%d' % lod)
    if lod == 0:
        ext_x(p, [(0.0, 0.0), (0.2, 0.0), (0.26, 0.05), (0.28, 0.12), (0.28, 0.34), (0.0, 0.34)], -0.5, 0.5, 'galv')
        for k in range(3):
            y = -0.07 * (k + 1)
            p.box(0, y, 0.05, 0.96, 0.065, 0.03, 'galv', skip=('back',))
        p.box(0, -0.25, 0.06, 0.96, 0.04, 0.05, 'steel', skip=('back',))
        p.box(0.3, -0.22, 0.09, 0.08, 0.02, 0.02, 'dark')        # a handle on the bottom bar
    else:
        p.box(0, 0.0, 0.14, 1.0, 0.34, 0.28, 'galv', skip=('back',))
        p.box(0, -0.21, 0.05, 0.96, 0.21, 0.03, 'galv', skip=('back',))
    for x in (-0.49, 0.49):
        p.box(x, -3.0, 0.04, 0.02, 3.0, 0.08, 'steel', skip=('back',))
    return add(p)


def sign_frame(lod):
    # a metal frame round the shop's sign band (x: width; the band of the first kit's fascia, 0 to 1.15 m): bars round
    # the painted name and three gooseneck lamps over it
    p = Piece('signFrame.L%d' % lod)
    z = 0.2
    p.box(0, 0.86, z / 2, 1.0, 0.1, z, 'dark', skip=('back',))
    p.box(0, 0.04, z / 2, 1.0, 0.08, z, 'dark', skip=('back',))
    for x in (-0.48, 0.48):
        p.box(x, 0.12, z / 2, 0.04, 0.74, z, 'dark', skip=('back', 'top', 'bottom'))
    if lod == 0:
        for x in (-0.33, 0.0, 0.33):
            p.box(x, 1.22, 0.02, 0.06, 0.1, 0.04, 'dark', skip=('back',))
            p.beam((x, 1.27, 0.03), (x, 1.5, 0.3), 0.025, 'dark', sides=4)
            p.beam((x, 1.5, 0.3), (x, 1.42, 0.62), 0.025, 'dark', sides=4)
            p.cone(x, 1.3, 0.66, 0.09, 0.14, 'dark', seg=6)
            p.poly([(x + 0.085 * math.cos(k / 6 * math.tau), 1.299, 0.66 + 0.085 * math.sin(k / 6 * math.tau)) for k in range(6)], 'lamp')
    else:
        p.box(0, 1.2, 0.2, 1.0, 0.05, 0.4, 'dark')
    return add(p)


def neon_frame(lod):
    # a neon outline round the shop's sign band (x: width), on stand-off clips, an underline flourish, a transformer box
    p = Piece('neonFrame.L%d' % lod)
    z, t = 0.13, 0.035
    x0, x1, y0, y1 = -0.46, 0.46, 0.14, 0.92
    if lod == 0:
        r, n = 0.06, 2
        loop = []
        for (cx, cy, a0) in ((x1 - r, y0 + r, -math.pi / 2), (x1 - r, y1 - r, 0.0), (x0 + r, y1 - r, math.pi / 2), (x0 + r, y0 + r, math.pi)):
            for k in range(n + 1):
                a = a0 + math.pi / 2 * k / n
                loop.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        for k in range(len(loop)):
            a, b = loop[k], loop[(k + 1) % len(loop)]
            p.beam((a[0], a[1], z), (b[0], b[1], z), t, 'neon', sides=3)
        wave = [(-0.3 + 0.6 * k / 6, 0.07 + 0.025 * (1 if k % 2 else -1)) for k in range(7)]
        for a, b in zip(wave, wave[1:]):
            p.beam((a[0], a[1], z), (b[0], b[1], z), t * 0.8, 'neon', sides=3)
        for (x, y) in ((x0, 0.5), (x1, 0.5), (-0.25, y1), (0.25, y0)):
            p.box(x, y - 0.02, z / 2, 0.025, 0.04, z, 'dark', skip=('back',))
        p.box(x1 + 0.03, 0.0, 0.05, 0.03, 0.12, 0.1, 'dark', skip=('back',))
    else:
        for (a, b) in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
            p.beam((a[0], a[1], z), (b[0], b[1], z), t * 1.2, 'neon', sides=3)
    return add(p)


# ================================================================== entrance canopies
def porte_cochere(lod):
    # a hotel's porte-cochere (none: 7 m wide, 5 m out from the wall, 3.6 m clear): a flat slab with a deep fascia,
    # lit panels under it, two round columns at the front
    p = Piece('porteCochere.L%d' % lod)
    W, D, Y = 7.0, 5.0, 3.6
    p.box(0, Y, D / 2, W, 0.45, D, 'render', skip=('back',))
    if lod == 0:
        p.box(0, Y + 0.45, D / 2 + 0.02, W + 0.1, 0.12, D + 0.04, 'trim', skip=('back', 'bottom'))
        p.box(0, Y - 0.08, D + 0.02, W + 0.04, 0.12, 0.06, 'trim', skip=('back',))
        for s in (-1, 1):
            p.box(s * (W / 2 + 0.02), Y - 0.08, D / 2, 0.06, 0.12, D, 'trim', skip=('back',))
        for x in (-2.4, 0.0, 2.4):
            for z in (1.6, 3.4):
                p.quad((x - 0.4, Y - 0.002, z + 0.25), (x + 0.4, Y - 0.002, z + 0.25), (x + 0.4, Y - 0.002, z - 0.25), (x - 0.4, Y - 0.002, z - 0.25), 'lamp')
    else:
        p.quad((-2.5, Y - 0.002, 3.2), (2.5, Y - 0.002, 3.2), (2.5, Y - 0.002, 1.8), (-2.5, Y - 0.002, 1.8), 'lamp')
    seg = 12 if lod == 0 else 6
    for x in (-3.0, 3.0):
        p.cylinder(x, 0.0, D - 0.5, 0.26, Y, 'render', seg=seg, top=False)
        if lod == 0:
            p.box(x, 0.0, D - 0.5, 0.7, 0.3, 0.7, 'stone', skip=('bottom',))
            p.cylinder(x, Y - 0.25, D - 0.5, 0.26, 0.25, 'trim', seg=seg, top=False, r2=0.36)
    return add(p)


def canopy_deco(lod):
    # an Art Deco entrance canopy (x: width): a thin slab with a rounded front, three speed lines round its edge,
    # a lit disc under it
    p = Piece('canopyDeco.L%d' % lod)
    D = 1.6
    seg = 14 if lod == 0 else 6
    out = squircle(-0.5, 0.5, D, seg, n=3.0)
    prism(p, out, 0.0, 0.22, 'render', top='render', bottom='render')
    if lod == 0:
        for y in (0.03, 0.09, 0.15):
            band_along(p, out[1:-1], y, y + 0.035, 0.02, 'trim')
        n = 10
        p.poly([(0.12 * math.cos(-k / n * math.tau), -0.003, D * 0.45 + 0.25 * math.sin(-k / n * math.tau)) for k in range(n)], 'lamp')
    return add(p)


# ================================================================== rooftop plant
def roof_hvac(lod):
    # a packaged rooftop unit (xyz: a unit box stretched to the old box): a casing, a condenser grille on one side,
    # two big fans on the top, a duct curb, service doors with handles
    p = Piece('roofHvac.L%d' % lod)
    s = 1.02
    p.box(0, 0.0, 0, s, 0.82, s, 'case', skip=('bottom',))
    p.box(0.26, 0.82, -0.18, 0.42, 0.14, 0.5, 'galv', skip=('bottom',))
    seg = 12 if lod == 0 else 6
    for x in (-0.24, 0.24):
        p.cylinder(x, 0.82, 0.24, 0.2, 0.06, 'grille', seg=seg, top=lod == 1)
    if lod == 0:
        p.box(0, 0.0, 0, s + 0.04, 0.07, s + 0.04, 'steel', skip=('bottom', 'top'))
        p.box(0, 0.14, s / 2 + 0.005, s * 0.88, 0.6, 0.01, 'grille', skip=('back',))
        for k in range(7):
            p.box(0, 0.18 + k * 0.08, s / 2 + 0.012, s * 0.86, 0.018, 0.012, 'case', skip=('back',))
        for x in (-0.24, 0.24):
            p.poly([(x + 0.18 * math.cos(k / seg * math.tau), 0.85, 0.24 + 0.18 * math.sin(k / seg * math.tau)) for k in reversed(range(seg))], 'dark')
            for a in (0.0, math.pi / 3, 2 * math.pi / 3):
                p.beam((x - 0.2 * math.cos(a), 0.89, 0.24 - 0.2 * math.sin(a)), (x + 0.2 * math.cos(a), 0.89, 0.24 + 0.2 * math.sin(a)), 0.015, 'grille', sides=3)
        for x in (-0.3, 0.05, 0.38):
            p.box(x, 0.1, -s / 2 - 0.005, 0.28, 0.62, 0.01, 'case', skip=('front',))
            p.box(x + 0.1, 0.4, -s / 2 - 0.015, 0.03, 0.08, 0.01, 'dark', skip=('front',))
    return add(p, wall=False)


def chiller(lod):
    # an air-cooled chiller (xyz: a unit box stretched to the old box): base rails, sloping coil grilles down both
    # long sides, a row of three fans on the top deck, a control box at one end
    p = Piece('chiller.L%d' % lod)
    for z in (-0.4, 0.4):
        p.box(0, 0.0, z, 1.04, 0.07, 0.08, 'steel', skip=('bottom',))
    p.box(0.44, 0.07, 0, 0.16, 0.8, 0.98, 'case', skip=('bottom',))       # the control end
    xa, xb = -0.52, 0.36
    for s in (-1, 1):
        a, b, c, d = (xa, 0.07, s * 0.36), (xb, 0.07, s * 0.36), (xb, 0.8, s * 0.5), (xa, 0.8, s * 0.5)
        if s > 0: p.quad(a, b, c, d, 'grille')
        else: p.quad(b, a, d, c, 'grille')
        if lod == 0:
            for k in range(6):
                t = (k + 0.5) / 6
                y, z = 0.07 + 0.73 * t, s * (0.36 + 0.14 * t) + s * 0.006
                p.beam((xa, y, z), (xb, y, z), 0.012, 'case', sides=3)
    p.poly([(xa, 0.07, -0.36), (xa, 0.07, 0.36), (xa, 0.8, 0.5), (xa, 0.8, -0.5)], 'case')
    p.quad((xa, 0.8, 0.5), (xb, 0.8, 0.5), (xb, 0.8, -0.5), (xa, 0.8, -0.5), 'case')
    seg = 10 if lod == 0 else 6
    for x in (-0.37, -0.08, 0.21):
        p.cylinder(x, 0.8, 0, 0.13, 0.14, 'case', seg=seg, top=False)
        p.poly([(x + 0.12 * math.cos(k / seg * math.tau), 0.9, 0.12 * math.sin(k / seg * math.tau)) for k in reversed(range(seg))], 'dark')
        if lod == 0:
            p.beam((x - 0.13, 0.94, 0), (x + 0.13, 0.94, 0), 0.012, 'grille', sides=3)
            p.beam((x, 0.94, -0.13), (x, 0.94, 0.13), 0.012, 'grille', sides=3)
    return add(p, wall=False)


def dish_cluster(lod):
    # satellite dishes on a ballasted sled (none, about 2.4 x 1.6 m): three dishes of different sizes on posts, their feeds
    p = Piece('dishCluster.L%d' % lod)
    for z in (-0.7, 0.7):
        p.box(0, 0.0, z, 2.4, 0.08, 0.08, 'galv', skip=('bottom',))
    for x in (-1.1, 0.0, 1.1):
        p.box(x, 0.0, 0, 0.08, 0.08, 1.48, 'galv', skip=('bottom',))
    if lod == 0:
        for x in (-0.8, 0.8):
            for z in (-0.45, 0.45):
                p.box(x, 0.08, z, 0.4, 0.12, 0.3, 'concrete', skip=('bottom',))
    seg = 12 if lod == 0 else 6
    for (x, r, h, tilt) in ((-0.7, 0.6, 1.25, 0.65), (0.35, 0.45, 1.0, 0.55), (0.95, 0.32, 0.8, 0.75)):
        p.beam((x, 0.08, 0), (x, h, 0), 0.07, 'galv', sides=4)
        # the dish: a shallow bowl facing up and to +z (tilt from the vertical), seen from both sides
        cy, cz = h + 0.1, 0.05
        nx, ny, nz = 0.0, math.cos(tilt), math.sin(tilt)
        ux, uy, uz = 1.0, 0.0, 0.0
        vx, vy, vz = 0.0, -nz, ny
        dep = r * 0.22
        centre = (x - nx * dep, cy - ny * dep, cz - nz * dep)
        rim = [(x + r * (ux * math.cos(a) + vx * math.sin(a)), cy + r * (uy * math.cos(a) + vy * math.sin(a)), cz + r * (uz * math.cos(a) + vz * math.sin(a)))
               for a in (k / seg * math.tau for k in range(seg))]
        for k in range(seg):
            j = (k + 1) % seg
            p.poly([centre, rim[j], rim[k]], 'whitePaint')
            p.poly([centre, rim[k], rim[j]], 'case')
        f = (x + nx * r * 0.8, cy + ny * r * 0.8, cz + nz * r * 0.8)
        p.beam(rim[seg * 3 // 4], f, 0.03, 'grille', sides=3)
        if lod == 0:
            p.box(f[0], f[1] - 0.05, f[2], 0.08, 0.1, 0.08, 'dark')
            p.beam(rim[seg // 4], f, 0.02, 'grille', sides=3)
    return add(p, wall=False)


def roof_billboard(lod):
    # a rooftop billboard (none: a 9 x 3.2 m face 3 m over the roof, facing +z): the lit face in the building's
    # advertiser colour, its frame, a steel structure behind, a catwalk with a rail, four lamps on arms
    p = Piece('roofBillboard.L%d' % lod)
    W, y0, y1 = 9.0, 3.0, 6.2
    p.quad((-W / 2, y0, 0.0), (W / 2, y0, 0.0), (W / 2, y1, 0.0), (-W / 2, y1, 0.0), 'signLit')
    p.quad((W / 2, y0, -0.06), (-W / 2, y0, -0.06), (-W / 2, y1, -0.06), (W / 2, y1, -0.06), 'case')
    p.box(0, y1, -0.03, W + 0.1, 0.08, 0.1, 'dark')
    p.box(0, y0 - 0.08, -0.03, W + 0.1, 0.08, 0.1, 'dark')
    for x in (-W / 2, W / 2):
        p.box(x, y0, -0.03, 0.08, y1 - y0, 0.1, 'dark', skip=('top', 'bottom'))
    posts = (-3.6, 0.0, 3.6)
    for x in posts:
        p.beam((x, 0.0, -0.9), (x, y1, -0.15), 0.16, 'steel')
        p.box(x, 0.0, -0.9, 0.5, 0.15, 0.5, 'concrete', skip=('bottom',))
    p.box(0, y0 - 0.2, 0.45, W, 0.06, 0.8, 'galv')
    if lod == 0:
        for x in posts:
            p.beam((x, 0.0, -2.4), (x, y1 - 1.0, -0.4), 0.1, 'steel')
            p.box(x, 0.0, -2.4, 0.4, 0.12, 0.4, 'concrete', skip=('bottom',))
        for y in (y0 + 0.9, y0 + 2.2):
            p.beam((-W / 2 + 0.3, y, -0.25), (W / 2 - 0.3, y, -0.25), 0.08, 'steel')
        p.beam((-W / 2, y0 + 0.8, 0.84), (W / 2, y0 + 0.8, 0.84), 0.04, 'steel')
        for k in range(7):
            x = -W / 2 + k * W / 6
            p.beam((x, y0 - 0.2, 0.84), (x, y0 + 0.8, 0.84), 0.035, 'steel', sides=3)
        for x in (-3.4, -1.1, 1.1, 3.4):
            p.beam((x, y1 + 0.05, -0.02), (x, y1 + 0.35, 0.9), 0.04, 'steel', sides=4)
            p.box(x, y1 + 0.18, 0.95, 0.35, 0.16, 0.22, 'dark')
            p.quad((x - 0.15, y1 + 0.178, 1.05), (x + 0.15, y1 + 0.178, 1.05), (x + 0.15, y1 + 0.178, 0.85), (x - 0.15, y1 + 0.178, 0.85), 'lamp')
    return add(p, wall=False)


def solar_array(lod):
    # a solar array (none, about 5.6 x 4.4 m): three rows of tilted panels in frames on rails and legs
    p = Piece('solarArray.L%d' % lod)
    L, depth, tilt = 5.6, 1.1, math.radians(20)
    for r in range(3):
        z0 = -1.6 + r * 1.6
        ylo, yhi = 0.35, 0.35 + depth * math.sin(tilt)
        zlo, zhi = z0 + depth * math.cos(tilt) / 2, z0 - depth * math.cos(tilt) / 2
        n = 4 if lod == 0 else 1
        gap = 0.03 if lod == 0 else 0.0
        for k in range(n):
            x0, x1 = -L / 2 + k * L / n + gap, -L / 2 + (k + 1) * L / n - gap
            p.quad((x0, ylo, zlo), (x1, ylo, zlo), (x1, yhi, zhi), (x0, yhi, zhi), 'solar')
            p.quad((x1, ylo - 0.03, zlo), (x0, ylo - 0.03, zlo), (x0, yhi - 0.03, zhi), (x1, yhi - 0.03, zhi), 'galv')
            if lod == 0:
                for t in (1 / 3, 2 / 3):
                    y, z = ylo + (yhi - ylo) * t, zlo + (zhi - zlo) * t
                    p.box((x0 + x1) / 2, y, z, x1 - x0, 0.008, 0.012, 'steel', skip=('bottom', 'back'))
        p.beam((-L / 2, ylo, zlo), (L / 2, ylo, zlo), 0.04, 'galv', sides=4 if lod == 0 else 3)
        p.beam((-L / 2, yhi, zhi), (L / 2, yhi, zhi), 0.04, 'galv', sides=4 if lod == 0 else 3)
        for x in ((-2.6, -0.9, 0.9, 2.6) if lod == 0 else (-2.6, 2.6)):
            p.beam((x, 0.0, zlo), (x, ylo, zlo), 0.05, 'galv', sides=3)
            p.beam((x, 0.0, zhi), (x, yhi, zhi), 0.05, 'galv', sides=3)
            if lod == 0: p.box(x, 0.0, z0, 0.12, 0.05, depth, 'galv', skip=('bottom',))
    return add(p, wall=False)


def elevator_overrun(lod):
    # a lift overrun (xyz: the old 3.2 x 3.0 x 3.6 stair-house box): a concrete box with a coping, a louvre band,
    # an access door on +z, a hatch on the roof, a caged ladder up the -x side
    p = Piece('elevatorOverrun.L%d' % lod)
    p.box(0, 0.0, 0, 1.0, 1.0, 1.0, 'render', skip=('bottom',))
    p.box(0, 1.0, 0, 1.05, 0.05, 1.05, 'stone', skip=('bottom',))
    p.box(0, 0.0, 0.505, 0.28, 0.66, 0.02, 'steel', skip=('back',))
    if lod == 0:
        p.box(0, 0.94, 0, 1.04, 0.06, 1.04, 'stone', skip=('top', 'bottom'))
        p.box(0.505, 0.62, 0, 0.012, 0.22, 0.7, 'grille', skip=('left',))
        for k in range(5):
            p.box(0.515, 0.64 + k * 0.04, 0, 0.012, 0.012, 0.68, 'galv', skip=('left',))
        p.box(0.2, 1.05, -0.15, 0.3, 0.05, 0.3, 'galv', skip=('bottom',))
        p.box(0.28, 0.72, 0.51, 0.05, 0.04, 0.03, 'lamp', skip=('back',))
        for z in (-0.08, 0.08):
            p.beam((-0.53, 0.0, z), (-0.53, 1.12, z), 0.02, 'iron', sides=3)
        for k in range(1, 9):
            p.beam((-0.53, k * 0.12, -0.08), (-0.53, k * 0.12, 0.08), 0.012, 'iron', sides=3)
        for y in (0.45, 0.75, 1.05):
            p.beam((-0.51, y, -0.12), (-0.66, y, -0.12), 0.012, 'iron', sides=3)
            p.beam((-0.66, y, -0.12), (-0.66, y, 0.12), 0.012, 'iron', sides=3)
            p.beam((-0.66, y, 0.12), (-0.51, y, 0.12), 0.012, 'iron', sides=3)
    return add(p, wall=False)


# ================================================================== the Florida Keys
def stilt_frame(lod):
    # the posts under a stilt house (xyz: modelled under a 10 x 9 m house lifted 2.6 m; the game scales it to the
    # house): six timber pilings, the two girders the floor sits on, cross bracing on every side
    p = Piece('stiltFrame.L%d' % lod)
    A, B, L = 10.0, 9.0, 2.6
    xs, zs = (-A / 2 + 0.4, 0.0, A / 2 - 0.4), (-B / 2 + 0.4, B / 2 - 0.4)
    for x in xs:
        for z in zs:
            p.box(x, 0.0, z, 0.28, L, 0.28, 'piling', skip=('bottom',) if lod == 0 else ('bottom', 'top'))
    for z in zs:
        p.box(0, L - 0.4, z, A - 0.6, 0.3, 0.24, 'wood')
    if lod == 0:
        for z in zs:
            for k in range(2):
                xa, xb = xs[k], xs[k + 1]
                p.beam((xa, 0.3, z + 0.16 * (1 if z > 0 else -1)), (xb, L - 0.45, z + 0.16 * (1 if z > 0 else -1)), 0.08, 'wood')
                p.beam((xb, 0.3, z + 0.16 * (1 if z > 0 else -1)), (xa, L - 0.45, z + 0.16 * (1 if z > 0 else -1)), 0.08, 'wood')
        for x in (xs[0], xs[2]):
            s = 1 if x > 0 else -1
            p.beam((x + s * 0.16, 0.3, zs[0]), (x + s * 0.16, L - 0.45, zs[1]), 0.08, 'wood')
            p.beam((x + s * 0.16, 0.3, zs[1]), (x + s * 0.16, L - 0.45, zs[0]), 0.08, 'wood')
        for x in (-2.5, 2.5):
            p.box(x, L - 0.3, 0, 0.16, 0.2, B - 0.8, 'wood', skip=('bottom',))
    return add(p, wall=False)


def stilt_deck(lod):
    # the deck across a stilt house's front (x: the house's width; 2.6 m out, its top 0.2 m over its foot): planks along
    # the wall, joists, a fascia board, a rail with balusters round the front and sides, a gap for the stair
    p = Piece('stiltDeck.L%d' % lod)
    D, top = 2.6, 0.2
    if lod == 0:
        n = 15
        for k in range(n):
            z0, z1 = k * D / n + 0.008, (k + 1) * D / n - 0.008
            p.box(0, top - 0.05, (z0 + z1) / 2, 1.0, 0.05, z1 - z0, 'deckWood', skip=('bottom', 'back') if k == 0 else ('bottom',))
        for z in (0.7, 1.5, 2.3):
            p.box(0, 0.0, z, 0.98, 0.15, 0.08, 'wood', skip=('top',))
        p.box(0, -0.05, D - 0.02, 1.0, 0.25, 0.04, 'whitePaint', skip=('back',))
    else:
        p.box(0, top - 0.06, D / 2, 1.0, 0.06, D, 'deckWood', skip=('back',))
        p.box(0, 0.0, D - 0.02, 1.0, top - 0.06, 0.04, 'whitePaint', skip=('back', 'top'))
    yr = top + 0.95
    gap0, gap1 = -0.47, -0.28     # (where the stair comes up, kit x as a share of the house's width: the generator's +u is kit -x)
    for (x0, x1) in ((-0.5, gap0), (gap1, 0.5)):
        p.box((x0 + x1) / 2, yr, D - 0.05, x1 - x0, 0.06, 0.1, 'whitePaint')
        if lod == 0: p.box((x0 + x1) / 2, top + 0.1, D - 0.05, x1 - x0, 0.05, 0.06, 'whitePaint')
    for s in (-1, 1):
        p.box(s * 0.495, yr, D / 2, 0.01, 0.06, D, 'whitePaint')
        if lod == 0: p.box(s * 0.495, top + 0.1, D / 2, 0.008, 0.05, D, 'whitePaint')
    posts = [-0.5, gap0, gap1, 0.0, 0.25, 0.5]
    for x in posts:
        p.box(x * 0.99, top, D - 0.05, 0.012, yr - top, 0.1, 'whitePaint', skip=('bottom', 'top'))
    if lod == 0:
        for (x0, x1) in ((-0.5, gap0), (gap1, 0.5)):
            n = int((x1 - x0) / 0.03)
            for k in range(1, n):
                x = x0 + k * (x1 - x0) / n
                flatbar(p, x - 0.0018, D - 0.05, x + 0.0018, D - 0.05, top + 0.15, yr, 'whitePaint')
        for s in (-1, 1):
            for k in range(1, 18):
                z = k * D / 18
                flatbar(p, s * 0.495, z - 0.02, s * 0.495, z + 0.02, top + 0.15, yr, 'whitePaint')
    return add(p)


def stilt_stair(lod):
    # the stair up to a stilt house's deck (none; y: modelled for a 2.6 m rise, the game scales it to the lift): it
    # comes down from the deck's front edge (z 0) 3.4 m out; stringers, treads, a handrail each side on posts
    p = Piece('stiltStair.L%d' % lod)
    R, Rn, w = 2.6, 3.4, 1.0
    n = 12
    for s in (-1, 1):
        p.beam((s * w / 2, R - 0.1, 0.0), (s * w / 2, -0.05, Rn), 0.08 if lod == 0 else 0.1, 'wood')
    for k in range(n if lod == 0 else 6):
        t = (k + 0.5) / (n if lod == 0 else 6)
        p.box(0, R * (1 - t) - 0.02, Rn * t, w - 0.05, 0.04, 0.26, 'deckWood', skip=('bottom',) if lod == 0 else ())
    for s in (-1, 1):
        p.beam((s * (w / 2 + 0.04), R + 0.9, 0.0), (s * (w / 2 + 0.04), 0.9, Rn), 0.05, 'whitePaint', sides=4 if lod == 0 else 3)
        if lod == 0:
            for t in (0.0, 0.5, 1.0):
                p.beam((s * (w / 2 + 0.04), R * (1 - t), Rn * t), (s * (w / 2 + 0.04), R * (1 - t) + 0.9, Rn * t), 0.06, 'whitePaint', sides=4)
            p.beam((s * (w / 2 + 0.04), R * 0.95 + 0.45, 0.0 + 0.1), (s * (w / 2 + 0.04), 0.45, Rn), 0.03, 'whitePaint', sides=3)
    p.box(0, -0.05, Rn + 0.3, w + 0.3, 0.1, 0.6, 'concrete', skip=('bottom',))
    return add(p, wall=False)


def tin_roof(lod):
    # a corrugated tin roof (xyz: the unit gable the generators draw, its ridge along z, eaves at x -0.5 and 0.5,
    # 1 high, its ends at z -0.5 and 0.5): ribs down the slopes, a ridge cap, fascia and barge boards, painted
    # gable ends; the tin takes the roof's own colour (tin or rust)
    p = Piece('tinRoof.L%d' % lod)
    for s in (-1, 1):
        a, b, c, d = (s * 0.5, 0.0, 0.5), (s * 0.5, 0.0, -0.5), (0.0, 1.0, -0.5), (0.0, 1.0, 0.5)
        if s < 0: p.quad(a, d, c, b, 'tin')
        else: p.quad(a, b, c, d, 'tin')
        # the underside of the eaves (seen from below)
        e = [(s * 0.5, -0.002, -0.5), (s * 0.5, -0.002, 0.5), (s * 0.42, -0.002, 0.5), (s * 0.42, -0.002, -0.5)]
        p.poly(e if s > 0 else list(reversed(e)), 'whitePaint')
    for z, sgn in ((0.5, 1), (-0.5, -1)):
        tri = [(-0.5, 0.0, z), (0.5, 0.0, z), (0.0, 1.0, z)]
        p.poly(tri if sgn > 0 else list(reversed(tri)), 'whitePaint')
    if lod == 0:
        n = 36
        for s in (-1, 1):
            # the slope's normal (out and up) for a rib's height
            nx, ny = s * 1.0, 0.5
            L = math.hypot(nx, ny); nx, ny = nx / L * 0.012, ny / L * 0.012
            for k in range(1, n):
                z = -0.5 + k / n
                w = 0.25 / n
                e0, e1 = (s * 0.5, 0.0), (s * 0.02, 0.96)
                p0 = (e0[0], e0[1], z - w); p1 = (e1[0], e1[1], z - w)
                q0 = (e0[0] + nx, e0[1] + ny, z); q1 = (e1[0] + nx, e1[1] + ny, z)
                r0 = (e0[0], e0[1], z + w); r1 = (e1[0], e1[1], z + w)
                if s > 0:
                    p.quad(p0, q0, q1, p1, 'tin'); p.quad(q0, r0, r1, q1, 'tin')
                else:
                    p.quad(p1, q1, q0, p0, 'tin'); p.quad(q1, r1, r0, q0, 'tin')
        for z in (0.5, -0.5):
            for s in (-1, 1):
                p.beam((s * 0.5, -0.02, z), (0.0, 0.99, z), 0.03, 'whitePaint', sides=4)
        for s in (-1, 1):
            p.beam((s * 0.5, -0.03, -0.5), (s * 0.5, -0.03, 0.5), 0.035, 'whitePaint', sides=4)
    # the ridge cap
    p.quad((-0.06, 0.95, 0.51), (0.0, 1.03, 0.51), (0.0, 1.03, -0.51), (-0.06, 0.95, -0.51), 'tin')
    p.quad((0.0, 1.03, 0.51), (0.06, 0.95, 0.51), (0.06, 0.95, -0.51), (0.0, 1.03, -0.51), 'tin')
    return add(p, wall=False)


def dock_deck(lod):
    # a 3 m section of a wooden dock (x: along the dock from 0 to 3, the game shortens the last; z: modelled 2.6 m
    # wide, scaled to the dock): planks across on two stringers, a pair of pilings at its start, a cleat
    p = Piece('dockDeck.L%d' % lod)
    L, W, top = 3.0, 2.6, 0.22
    if lod == 0:
        n = 18
        for k in range(n):
            x0, x1 = k * L / n + 0.01, (k + 1) * L / n - 0.01
            p.box((x0 + x1) / 2, top - 0.05, 0, x1 - x0, 0.05, W, 'deckWood', skip=('bottom',))
        for z in (-0.95, 0.95):
            p.box(L / 2, -0.12, z, L, 0.29, 0.1, 'wood', skip=('top',))
        for s in (-1, 1):
            p.box(L / 2, -0.06, s * (W / 2 + 0.03), L, 0.22, 0.05, 'wood', skip=('top',))
        cleat(p, L / 2, top, W / 2 - 0.15)
    else:
        p.box(L / 2, 0.0, 0, L, top, W, 'deckWood', skip=('bottom',))
    seg = 8 if lod == 0 else 5
    for s in (-1, 1):
        p.cylinder(0.12, -3.4, s * (W / 2 + 0.1), 0.14, 3.4 + top + 0.4, 'piling', seg=seg)
    return add(p, wall=False)


def dock_end(lod):
    # the head of a wooden dock (none; its end at x 0, the dock behind it at negative x, 2.6 m wide): two tall
    # bumper piles with white caps, an end board, a steel ladder down into the water, two cleats, a life-ring post
    p = Piece('dockEnd.L%d' % lod)
    W, top = 2.6, 0.22
    seg = 8 if lod == 0 else 5
    for s in (-1, 1):
        p.cylinder(0.05, -3.4, s * (W / 2 + 0.12), 0.17, 3.4 + top + 1.0, 'piling', seg=seg, top=False)
        p.cone(0.05, top + 1.0, s * (W / 2 + 0.12), 0.19, 0.16, 'whitePaint', seg=seg)
    p.box(0.03, -0.1, 0, 0.06, 0.32, W, 'wood')
    for z in (-0.25, 0.25):
        p.beam((0.12, top + 0.6, z), (0.12, -1.6, z), 0.04, 'steel', sides=4 if lod == 0 else 3)
    if lod == 0:
        for k in range(6):
            y = top - 0.25 - k * 0.3
            p.beam((0.12, y, -0.25), (0.12, y, 0.25), 0.03, 'steel', sides=4)
        p.beam((0.12, top + 0.6, -0.25), (0.12, top + 0.6, 0.25), 0.04, 'steel', sides=4)
        for s in (-1, 1):
            cleat(p, -0.5, top, s * (W / 2 - 0.2))
        p.box(-1.2, top, -W / 2 + 0.1, 0.1, 1.3, 0.1, 'wood', skip=('bottom',))
        n = 10
        ring = [(-1.2 + 0.28 * math.cos(k / n * math.tau), top + 0.9 + 0.28 * math.sin(k / n * math.tau), -W / 2 + 0.2) for k in range(n)]
        for k in range(n):
            p.beam(ring[k], ring[(k + 1) % n], 0.07, 'paintRed' if k % 3 else 'whitePaint', sides=4)
    return add(p, wall=False)


def boat_lift(lod):
    # a boat lift beside a dock (none, 8 m along x by 3.6 m, its foot at the water): four pilings, cross beams and two
    # steel top beams, a cradle of two bunks hung on cables, a winch wheel and its motor
    p = Piece('boatLift.L%d' % lod)
    X, Z, top = 3.6, 1.8, 3.2
    seg = 8 if lod == 0 else 5
    for x in (-X, X):
        for z in (-Z, Z):
            p.cylinder(x, -3.0, z, 0.16, top + 3.0, 'piling', seg=seg)
        p.box(x, top - 0.35, 0, 0.22, 0.3, 2 * Z + 0.5, 'wood')
    for z in (-Z, Z):
        p.box(0, top, z, 2 * X + 0.6, 0.25, 0.14, 'steel', skip=())
    for z in (-0.6, 0.6):
        p.box(0, -0.35, z, 6.4, 0.14, 0.18, 'wood')
        if lod == 0: p.box(0, -0.21, z, 6.2, 0.03, 0.2, 'dark', skip=('bottom',))
    for x in (-2.6, 2.6):
        p.box(x, -0.5, 0, 0.16, 0.15, 1.6, 'galv')
        for z in (-0.75, 0.75):
            p.beam((x, -0.35, z), (x, top, z * 2.4), 0.025, 'steel', sides=3)
    if lod == 0:
        wseg = 12
        cx, cy, cz = X - 0.6, top - 1.1, Z + 0.25
        rim = [(cx + 0.55 * math.cos(k / wseg * math.tau), cy + 0.55 * math.sin(k / wseg * math.tau), cz) for k in range(wseg)]
        for k in range(wseg):
            p.beam(rim[k], rim[(k + 1) % wseg], 0.05, 'steel', sides=4)
        for k in range(0, wseg, 3):
            p.beam((cx, cy, cz), rim[k], 0.03, 'steel', sides=3)
        p.cylinder(cx, cy - 0.06, cz - 0.15, 0.08, 0.12, 'steel', seg=6, bottom=True)
        p.box(X - 0.1, top + 0.25, Z, 0.5, 0.35, 0.4, 'whitePaint', skip=('bottom',))
        p.box(X - 0.1, top + 0.6, Z, 0.56, 0.05, 0.46, 'dark', skip=('bottom',))
    return add(p, wall=False)


# ================================================================== the Everglades
def shack_walls(lod):
    # plank walls round a shack (xyz: modelled round a 4.6 x 2.6 x 4.2 m box, 3 cm proud of it; the game scales it to
    # the box): lapped boards, corner boards, a ledged door on +z, shuttered windows on the sides; the shutters take
    # the building's colour
    p = Piece('shackWalls.L%d' % lod)
    W, D, H, o = 4.6, 4.2, 2.6, 0.03
    walls = [  # (centre on the wall line, the along-wall unit, the outward unit, the wall's length, its openings)
        ((0, D / 2), (1, 0), (0, 1), W, [(-0.45, 0.45, 0.0, 1.95)]),
        ((W / 2, 0), (0, -1), (1, 0), D, [(-0.55, 0.55, 1.0, 1.85)]),
        ((0, -D / 2), (-1, 0), (0, -1), W, []),
        ((-W / 2, 0), (0, 1), (-1, 0), D, [(-0.55, 0.55, 1.0, 1.85)] if lod == 0 else []),
    ]

    def K(wl, s, y, out):
        (cx, cz), (ax, az), (nx, nz), _, _ = wl
        return (cx + ax * s + nx * out, y, cz + az * s + nz * out)

    for wl in walls:
        Lw, opens = wl[3], wl[4]
        n = 12 if lod == 0 else 1
        hb = H / n
        for k in range(n):
            y0, y1 = k * hb, (k + 1) * hb
            # the board's run along the wall, broken where an opening is
            cuts = [(-Lw / 2, Lw / 2)]
            for (s0, s1, oy0, oy1) in opens:
                if y1 > oy0 and y0 < oy1:
                    nc = []
                    for (a, b) in cuts:
                        if s1 <= a or s0 >= b: nc.append((a, b)); continue
                        if s0 > a: nc.append((a, s0))
                        if s1 < b: nc.append((s1, b))
                    cuts = nc
            for (a, b) in cuts:
                if lod == 0:
                    lo, hi = o + 0.022, o + 0.004       # (a lapped board: its foot stands out over the one below)
                    p.quad(K(wl, a, y0, lo), K(wl, b, y0, lo), K(wl, b, y1, hi), K(wl, a, y1, hi), 'weatherWood')
                    p.quad(K(wl, b, y0, o), K(wl, b, y0, lo), K(wl, a, y0, lo), K(wl, a, y0, o), 'weatherWood')
                else:
                    p.quad(K(wl, a, y0, o), K(wl, b, y0, o), K(wl, b, y1, o), K(wl, a, y1, o), 'weatherWood')
        for (s0, s1, oy0, oy1) in opens:
            door = oy0 == 0.0
            # the frame round the opening, the door's leaf or the window's dark glass, recessed
            fr = 0.07
            for (a, b, c, d) in ((s0 - fr, s0, oy0, oy1 + fr), (s1, s1 + fr, oy0, oy1 + fr), (s0, s1, oy1, oy1 + fr)) + (() if door else ((s0 - fr, s1 + fr, oy0 - fr, oy0),)):
                p.quad(K(wl, a, c, o + 0.04), K(wl, b, c, o + 0.04), K(wl, b, d, o + 0.04), K(wl, a, d, o + 0.04), 'wood')
            p.quad(K(wl, s0, oy0, o - 0.02), K(wl, s1, oy0, o - 0.02), K(wl, s1, oy1, o - 0.02), K(wl, s0, oy1, o - 0.02), 'wood' if door else 'dark')
            if lod == 0:
                # the reveals of the opening
                for (a, b) in (((s0, oy0), (s0, oy1)), ((s1, oy1), (s1, oy0)), ((s0, oy1), (s1, oy1))):
                    p.quad(K(wl, a[0], a[1], o - 0.02), K(wl, b[0], b[1], o - 0.02), K(wl, b[0], b[1], o + 0.04), K(wl, a[0], a[1], o + 0.04), 'weatherWood')
                if door:
                    for y in (0.25, 1.65):
                        p.quad(K(wl, s0 + 0.06, y, o - 0.005), K(wl, s1 - 0.06, y, o - 0.005), K(wl, s1 - 0.06, y + 0.12, o - 0.005), K(wl, s0 + 0.06, y + 0.12, o - 0.005), 'weatherWood')
                    a0, a1 = K(wl, s0 + 0.1, 0.37, o - 0.006), K(wl, s1 - 0.1, 1.65, o - 0.006)
                    p.beam(a0, a1, 0.08, 'weatherWood', sides=4)
                else:
                    # two board shutters, one closed against the wall beside the window, one swung half open
                    sw = (s1 - s0) / 2
                    p.quad(K(wl, s0 - fr - sw, oy0, o + 0.05), K(wl, s0 - fr, oy0, o + 0.05), K(wl, s0 - fr, oy1, o + 0.05), K(wl, s0 - fr - sw, oy1, o + 0.05), 'woodPaint')
                    p.quad(K(wl, s0 - fr, oy0, o + 0.03), K(wl, s0 - fr - sw, oy0, o + 0.03), K(wl, s0 - fr - sw, oy1, o + 0.03), K(wl, s0 - fr, oy1, o + 0.03), 'woodPaint')
                    e = K(wl, s1 + fr, oy0, o + 0.05)
                    f = K(wl, s1 + fr + sw * 0.7, oy0, o + 0.05 + sw * 0.7)
                    g = (f[0], oy1, f[2]); h = (e[0], oy1, e[2])
                    plate2(p, e, f, g, h, 'woodPaint')
    # corner boards
    for (x, z) in ((W / 2, D / 2), (W / 2, -D / 2), (-W / 2, -D / 2), (-W / 2, D / 2)):
        p.box(x, 0.0, z, 0.16, H, 0.16, 'weatherWood', skip=('bottom',) if lod == 0 else ('bottom', 'top'))
    return add(p, wall=False)


def float_dock(lod):
    # a floating dock (x: modelled 9 m long, centred; 1.6 m wide; its foot at the water): black drums under a timber
    # frame, boards along it, a rubber rub rail down both sides, two cleats
    p = Piece('floatDock.L%d' % lod)
    L, W = 9.0, 1.6
    for z in (-0.5, 0.5):
        if lod == 0:
            for k in range(4):
                x0 = -L / 2 + 0.3 + k * (L - 0.6) / 4
                hcyl(p, (x0 + 0.1, 0.0, z), (x0 + (L - 0.6) / 4 - 0.1, 0.0, z), 0.3, 'rubber', sides=8)
        else:
            p.box(0, -0.25, z, L - 0.6, 0.45, 0.55, 'rubber', skip=('bottom',))
    p.box(0, 0.15, -W / 2 + 0.05, L, 0.18, 0.1, 'wood')
    p.box(0, 0.15, W / 2 - 0.05, L, 0.18, 0.1, 'wood')
    for x in (-L / 2 + 0.05, L / 2 - 0.05):
        p.box(x, 0.15, 0, 0.1, 0.18, W - 0.2, 'wood', skip=('top',))
    if lod == 0:
        n = 7
        for k in range(n):
            z0, z1 = -W / 2 + k * W / n + 0.01, -W / 2 + (k + 1) * W / n - 0.01
            p.box(0, 0.33, (z0 + z1) / 2, L, 0.04, z1 - z0, 'deckWood', skip=('bottom',))
        for s in (-1, 1):
            p.box(0, 0.17, s * (W / 2 + 0.03), L, 0.12, 0.06, 'rubber', skip=('top',))
            cleat(p, s * 2.8, 0.37, (W / 2 - 0.12), True)
    else:
        p.box(0, 0.33, 0, L, 0.04, W, 'deckWood', skip=('bottom',))
    return add(p, wall=False)


def dock_rail(lod):
    # a timber handrail along a walk (x: modelled 4 m long, centred, scaled to the run): posts every metre, a top
    # rail and a middle rail
    p = Piece('dockRail.L%d' % lod)
    xs = (-2.0, -1.0, 0.0, 1.0, 2.0) if lod == 0 else (-2.0, 0.0, 2.0)
    for x in xs:
        p.box(x, 0.0, 0, 0.1, 1.05, 0.1, 'weatherWood', skip=('bottom',))
    p.box(0, 1.0, 0, 4.0, 0.06, 0.14, 'weatherWood')
    if lod == 0: p.box(0, 0.5, 0.02, 4.0, 0.05, 0.05, 'weatherWood')
    return add(p, wall=False)


def fuel_pump(lod):
    # a marine fuel dispenser (none, 1.6 m): a red cabinet with a lit display each side, a hose on a holster,
    # a base, a bollard beside it
    p = Piece('fuelPump.L%d' % lod)
    p.box(0, 0.0, 0, 0.9, 0.12, 0.6, 'concrete', skip=('bottom',))
    p.box(0, 0.12, 0, 0.7, 1.15, 0.45, 'paintRed', skip=('bottom',))
    p.box(0, 1.27, 0, 0.74, 0.3, 0.5, 'whitePaint', skip=('bottom',))
    for s in (-1, 1):
        p.box(0, 1.32, s * 0.255, 0.5, 0.18, 0.01, 'screen', skip=('back',) if s > 0 else ('front',))
    if lod == 0:
        p.box(0, 1.57, 0, 0.8, 0.05, 0.56, 'paintRed', skip=('bottom',))
        p.box(0.37, 0.75, 0, 0.06, 0.2, 0.12, 'dark')
        hose = [(0.37, 0.85, 0.0), (0.45, 0.5, 0.05), (0.5, 0.2, 0.12), (0.45, 0.25, 0.25), (0.36, 0.7, 0.24), (0.36, 1.05, 0.15)]
        for a, b in zip(hose, hose[1:]):
            p.beam(a, b, 0.04, 'rubber', sides=4)
        for s in (-1, 1):
            p.box(0, 0.4, s * 0.23, 0.5, 0.25, 0.01, 'whitePaint', skip=('back',) if s > 0 else ('front',))
        p.cylinder(-0.75, 0.0, 0.0, 0.1, 0.8, 'paintYellow', seg=8)
        p.cone(-0.75, 0.8, 0.0, 0.11, 0.08, 'paintYellow', seg=8)
    return add(p, wall=False)


def wood_sign_frame(lod):
    # a roadside sign's timber frame (none: two posts 6.6 m apart, a 2 m sign between 4 and 6 m up, facing +z):
    # posts with caps, rails over and under the sign, knee braces, two lamps on arms in front of it
    p = Piece('woodSignFrame.L%d' % lod)
    X = 3.3
    for x in (-X, X):
        p.box(x, 0.0, -0.05, 0.24, 6.6, 0.24, 'weatherWood', skip=('bottom',))
        if lod == 0: p.box(x, 6.6, -0.05, 0.32, 0.06, 0.32, 'weatherWood', skip=('bottom',))
    for y in (3.82, 6.03):
        p.box(0, y, -0.05, 2 * X + 0.3, 0.15, 0.14, 'weatherWood')
    if lod == 0:
        for s in (-1, 1):
            p.beam((s * X, 3.0, -0.05), (s * (X - 0.9), 3.82, -0.05), 0.1, 'weatherWood')
        for x in (-1.6, 1.6):
            p.beam((x, 6.18, -0.02), (x, 6.6, 0.9), 0.04, 'steel', sides=4)
            p.box(x, 6.5, 0.95, 0.35, 0.14, 0.22, 'dark')
            p.quad((x - 0.15, 6.498, 1.05), (x + 0.15, 6.498, 1.05), (x + 0.15, 6.498, 0.85), (x - 0.15, 6.498, 0.85), 'lamp')
    return add(p, wall=False)


# (the order here is the order of the names in names.js, after the first file's)
BUILDERS = [deco_eyebrow, deco_fin, deco_porthole, deco_crown, deco_stripe, deco_tower_top,
            balcony_curved, balcony_box, balcony_iron, balcony_juliet,
            awning_striped, awning_box, canopy_rods, shutter_box, sign_frame, neon_frame,
            porte_cochere, canopy_deco,
            roof_hvac, chiller, dish_cluster, roof_billboard, solar_array, elevator_overrun,
            stilt_frame, stilt_deck, stilt_stair, tin_roof, dock_deck, dock_end, boat_lift,
            shack_walls, float_dock, dock_rail, fuel_pump, wood_sign_frame]


def main():
    clear_scene()
    mat = kit_material()
    report = []
    for b in BUILDERS:
        for lod in (0, 1):
            b(lod)
    for p, wall in pieces:
        obj = build_object(p, wall=wall)
        obj.data.materials.append(mat)
        report.append((p.name, p.tris()))
    os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT), export_format='GLB', use_selection=True, export_normals=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_materials='EXPORT',
                              export_yup=True, export_apply=False, export_extras=False, export_texcoords=False)
    tot = 0
    for n, t in report:
        print('%-24s %5d triangles' % (n, t))
        tot += t
    print('pieces: %d, triangles in all: %d, file: %s (%d bytes)' % (len(report), tot, OUT, os.path.getsize(OUT)))


main()
