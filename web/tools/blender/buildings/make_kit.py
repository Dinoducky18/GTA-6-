# The building kit: every piece the game places on and round its buildings near the
# player, each at two levels of detail (".L0" near, ".L1" further), written to one glTF
# binary file. Original designs, made from scripts (nothing copied or traced).
#
#   /tmp/bpyenv/bin/python web/tools/blender/buildings/make_kit.py [out.glb]
#   node web/tools/blender/buildings/pack_kit.mjs          (then: makes the file small)
#
# (Blender's Python module, bpy 5.x: `uv venv -p 3.11 /tmp/bpyenv && uv pip install
# --python /tmp/bpyenv/bin/python bpy`.) The default output is
# web/models/buildings/kit.glb. Kit space and the colour layers: see kit_lib.py.
#
# How the game scales a piece is said in the comment over each builder below: 'x' stretched
# along the wall to a width, 'xy' also to a height, 'xyz' a unit box stretched to a size,
# 'mitre' stretched along the wall with its ends cut at 45 degrees (cornices, copings; the
# list is web/src/world/kit/names.js MITRE), 'none' as modelled, in metres. The order of
# the pieces the game knows is names.js PIECE_NAMES (a piece is found by its name).

import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
from kit_lib import Piece, build_object, clear_scene, kit_material  # noqa: E402

OUT = sys.argv[-1] if sys.argv[-1].endswith('.glb') else os.path.join(HERE, '..', '..', '..', 'models', 'buildings', 'kit.glb')

pieces = []      # (Piece, wall)


def add(p, wall=True):
    pieces.append((p, wall))
    return p


# ------------------------------------------------------------------ window sill (x: width)
def sill(lod):
    p = Piece('sill.L%d' % lod)
    if lod == 0:
        # a stone sill: the top falls to the front, a drip under the nose, the ends a little proud of the opening
        prof = [(0.0, 0.075), (0.13, 0.06), (0.16, 0.045), (0.16, 0.0), (0.135, 0.0), (0.13, 0.018), (0.115, 0.0), (0.0, 0.0)]
    else:
        prof = [(0.0, 0.07), (0.15, 0.06), (0.15, 0.0), (0.0, 0.0)]
    extrude_open(p, prof, -0.5, 0.5, 'stone')
    return add(p)


def extrude_open(p, prof, x0, x1, m):
    """The profile from the wall's top round to the wall's foot (clockwise), the part against the wall left open."""
    n = len(prof)
    for k in range(n - 1):
        a, b = prof[k], prof[k + 1]
        p.quad((x0, a[1], a[0]), (x0, b[1], b[0]), (x1, b[1], b[0]), (x1, a[1], a[0]), m)
    p.poly([(x1, y, z) for (z, y) in prof], m)
    p.poly([(x0, y, z) for (z, y) in reversed(prof)], m)


# ------------------------------------------------------------------ window head (x: width)
def lintel(lod):
    p = Piece('lintel.L%d' % lod)
    if lod == 0:
        # a hood: a flat band with a small moulded cap over it and a keystone in the middle
        extrude_open(p, [(0.0, 0.3), (0.075, 0.3), (0.095, 0.27), (0.075, 0.24), (0.05, 0.24), (0.05, 0.0), (0.0, 0.0)], -0.5, 0.5, 'stone')
        p.box(0, -0.04, 0.035, 0.07, 0.3, 0.07, 'stone', skip=('back',))
    else:
        p.box(0, 0, 0.025, 1.0, 0.27, 0.05, 'stone', skip=('back',))
    return add(p)


# ------------------------------------------------------------------ cornice and parapet (mitre)
def cornice(lod):
    p = Piece('cornice.L%d' % lod)
    if lod == 0:
        # fascia, a bed moulding, the corona (the deep band that throws the shadow), a cap; 0.75 m tall, 0.5 m out
        prof = [(0.0, 0.75), (0.5, 0.75), (0.52, 0.72), (0.5, 0.69), (0.46, 0.66), (0.46, 0.5), (0.36, 0.47), (0.34, 0.42),
                (0.2, 0.36), (0.16, 0.3), (0.13, 0.3), (0.13, 0.14), (0.09, 0.1), (0.07, 0.04), (0.04, 0.0), (0.0, 0.0)]
    else:
        prof = [(0.0, 0.75), (0.5, 0.75), (0.5, 0.5), (0.2, 0.36), (0.13, 0.14), (0.0, 0.0)]
    extrude_open(p, prof, -0.5, 0.5, 'render')
    return add(p)


def coping(lod):
    # a parapet on the roof edge, 0.9 m, its outer face the wall's own, with a coping stone over it
    p = Piece('coping.L%d' % lod)
    if lod == 0:
        prof = [(-0.3, 0.0), (-0.3, 0.84), (-0.34, 0.86), (-0.34, 0.96), (0.06, 0.96), (0.06, 0.86), (0.02, 0.84), (0.0, 0.84), (0.0, 0.0)]
    else:
        prof = [(-0.3, 0.0), (-0.3, 0.96), (0.05, 0.96), (0.05, 0.84), (0.0, 0.84), (0.0, 0.0)]
    # (inner face from the roof up, the cap, the outer face down to the wall line)
    n = len(prof)
    for k in range(n - 1):
        a, b = prof[k], prof[k + 1]
        m = 'concrete' if a[1] > 0.83 and b[1] > 0.83 else 'render'
        p.quad((-0.5, a[1], a[0]), (-0.5, b[1], b[0]), (0.5, b[1], b[0]), (0.5, a[1], a[0]), m)
    p.poly([(0.5, y, z) for (z, y) in prof], 'concrete')
    p.poly([(-0.5, y, z) for (z, y) in reversed(prof)], 'concrete')
    return add(p)


# ------------------------------------------------------------------ balconies (x: width)
def balcony_rail(lod):
    p = Piece('balcony.L%d' % lod)
    D = 0.95
    # the slab: thin at the edge, a drip line under it
    p.box(0, -0.16, D / 2, 1.0, 0.16, D, 'concrete', skip=('back',))
    if lod == 0:
        p.box(0, -0.2, D - 0.04, 1.0, 0.04, 0.03, 'concrete', skip=('back', 'top'))
        # iron rail: a top rail, a bottom rail, balusters, corner posts
        y1 = 1.02
        for (x0, z0, x1, z1) in [(-0.5, D - 0.03, 0.5, D - 0.03), (-0.49, 0.0, -0.49, D - 0.03), (0.49, 0.0, 0.49, D - 0.03)]:
            p.beam((x0, y1, z0), (x1, y1, z1), 0.045, 'iron')
            p.beam((x0, 0.1, z0), (x1, 0.1, z1), 0.03, 'iron')
        # balusters: flat bars seen from both sides (two triangles a face)
        def bar(x0, z0, x1, z1):
            a, b, c, d = (x0, 0.0, z0), (x1, 0.0, z1), (x1, y1, z1), (x0, y1, z0)
            p.quad(a, b, c, d, 'iron'); p.quad(b, a, d, c, 'iron')
        for k in range(8):
            x = -0.42 + k * 0.12
            bar(x - 0.009, D - 0.03, x + 0.009, D - 0.03)
        for k in range(1, 5):
            z = k * (D - 0.03) / 5
            for x in (-0.49, 0.49):
                bar(x, z - 0.009, x, z + 0.009)
    else:
        # the rail as bars: a top rail and a bottom rail round the front and sides, a post at each corner and in the middle
        y1 = 1.0
        for (x0, z0, x1, z1) in [(-0.5, D - 0.03, 0.5, D - 0.03), (-0.49, 0.0, -0.49, D - 0.03), (0.49, 0.0, 0.49, D - 0.03)]:
            p.beam((x0, y1, z0), (x1, y1, z1), 0.05, 'iron', sides=3)
            p.beam((x0, 0.12, z0), (x1, 0.12, z1), 0.035, 'iron', sides=3)
        for x in (-0.49, 0.0, 0.49):
            p.beam((x, 0.0, D - 0.03), (x, y1, D - 0.03), 0.04, 'iron', sides=3)
    return add(p)


def balcony_glass(lod):
    p = Piece('balconyGlass.L%d' % lod)
    D = 1.1
    p.box(0, -0.18, D / 2, 1.0, 0.18, D, 'concrete', skip=('back',))
    for (x0, z0, x1, z1) in [(-0.5, D - 0.05, 0.5, D - 0.05), (-0.48, 0.02, -0.48, D - 0.05), (0.48, 0.02, 0.48, D - 0.05)]:
        if lod == 0:
            p.beam((x0, 1.05, z0), (x1, 1.05, z1), 0.05, 'steel')
        # the glass, both faces
        a, b, c, d = (x0, 0.04, z0), (x1, 0.04, z1), (x1, 1.02, z1), (x0, 1.02, z0)
        p.quad(a, b, c, d, 'glass'); p.quad(b, a, d, c, 'glass')
    return add(p)


def balcony_solid(lod):
    # rendered parapet front with a rounded nose (the Art Deco and hotel fronts)
    p = Piece('balconySolid.L%d' % lod)
    D = 0.9
    seg = 6 if lod == 0 else 2
    pts = [(-0.5, 0.0)]
    for k in range(seg + 1):
        a = math.pi * k / seg
        pts.append((-0.5 + 0.0 * a, 0))
    # plan outline: a rectangle whose front corners are rounded by r
    r = 0.3
    outline = [(-0.5, 0.0)]
    for k in range(seg + 1):
        a = math.pi / 2 * k / seg
        outline.append((-0.5 + r - r * math.cos(a), D - r + r * math.sin(a)))
    for k in range(seg + 1):
        a = math.pi / 2 * k / seg
        outline.append((0.5 - r + r * math.sin(a), D - r + r * math.cos(a)))
    outline.append((0.5, 0.0))
    y0, y1 = -0.16, 1.0
    for k in range(len(outline) - 1):
        (xa, za), (xb, zb) = outline[k], outline[k + 1]
        p.quad((xa, y0, za), (xb, y0, zb), (xb, y1, zb), (xa, y1, za), 'render')
        if lod == 0:
            # the inner face of the parapet, 0.1 in
            pass
    p.poly([(x, y1, z) for (x, z) in reversed(outline)], 'render')
    p.poly([(x, y0, z) for (x, z) in outline], 'concrete')
    return add(p)


# ------------------------------------------------------------------ fire escape, one storey (none: 3.4 m storey, the game scales y)
def fire_escape(lod):
    p = Piece('fireEscape.L%d' % lod)
    W, D, H = 2.3, 1.05, 3.4
    # the landing: a grating slab with a frame
    p.box(0, H - 0.08, D / 2, W, 0.08, D, 'iron', skip=('back',))
    if lod == 0:
        # rails round the landing, posts, a mid rail
        for (x0, z0, x1, z1) in [(-W / 2, D, W / 2, D), (-W / 2, 0.02, -W / 2, D), (W / 2, 0.02, W / 2, D)]:
            p.beam((x0, H + 0.95, z0), (x1, H + 0.95, z1), 0.04, 'iron')
            p.beam((x0, H + 0.5, z0), (x1, H + 0.5, z1), 0.025, 'iron')
        for x in (-W / 2, -W / 6, W / 6, W / 2):
            p.beam((x, H - 0.08, D), (x, H + 0.95, D), 0.035, 'iron')
        for x in (-W / 2, W / 2):
            p.beam((x, H - 0.08, 0.05), (x, H + 0.95, 0.05), 0.035, 'iron')
        # brackets under the landing back to the wall
        for x in (-W / 2 + 0.1, W / 2 - 0.1):
            p.beam((x, H - 0.08, D - 0.05), (x, H - 0.75, 0.0), 0.04, 'iron')
        # the stair flight from the landing below (its right end) up to this one's left, two stringers and treads
        xa, xb, za, zb = W / 2 - 0.25, -W / 2 + 0.75, D * 0.5, D * 0.5
        for dz in (-0.3, 0.3):
            p.beam((xa, 0.0, za + dz), (xb, H - 0.08, zb + dz), 0.05, 'iron')
        nst = 12
        for k in range(1, nst):
            t = k / nst
            x = xa + (xb - xa) * t
            y = (H - 0.08) * t
            p.box(x, y - 0.03, za, 0.2, 0.03, 0.6, 'iron', skip=('back', 'front'))
        # the flight's hand rail
        p.beam((xa, 0.95, za + 0.32), (xb, H + 0.9, zb + 0.32), 0.035, 'iron')
    else:
        # the rails as bars, a post at each corner, the flight as two stringers and a sloping slab of treads
        for (x0, z0, x1, z1) in [(-W / 2, D, W / 2, D), (-W / 2, 0.02, -W / 2, D), (W / 2, 0.02, W / 2, D)]:
            p.beam((x0, H + 0.95, z0), (x1, H + 0.95, z1), 0.05, 'iron', sides=3)
        for x in (-W / 2, W / 2):
            p.beam((x, H - 0.08, D), (x, H + 0.95, D), 0.05, 'iron', sides=3)
        xa, xb = W / 2 - 0.25, -W / 2 + 0.75
        a, b, c, d = (xa, 0.0, D * 0.25), (xa, 0.0, D * 0.75), (xb, H - 0.08, D * 0.75), (xb, H - 0.08, D * 0.25)
        p.quad(a, b, c, d, 'iron'); p.quad(b, a, d, c, 'iron')
        p.beam((xa, 0.95, D * 0.8), (xb, H + 0.9, D * 0.8), 0.04, 'iron', sides=3)
    return add(p)


def fire_ladder(lod):
    # the drop ladder under the lowest landing
    p = Piece('fireLadder.L%d' % lod)
    for x in (-0.22, 0.22):
        p.beam((x, 0.0, 0.85), (x, 2.4, 0.85), 0.04, 'iron')
    if lod == 0:
        for k in range(1, 8):
            p.beam((-0.22, k * 0.3, 0.85), (0.22, k * 0.3, 0.85), 0.025, 'iron', sides=3)
    return add(p)


# ------------------------------------------------------------------ a wall-hung air-conditioning unit (none)
def ac_wall(lod):
    p = Piece('acWall.L%d' % lod)
    w, h, d = 0.8, 0.5, 0.45
    if lod == 0:
        p.box(0, 0, d / 2 + 0.02, w, h, d, 'case', skip=('back', 'front'))
        # the front: a frame round a grille with a fan behind it, on the left; a plain panel on the right
        z = d + 0.02
        p.quad((-w / 2, 0, z), (w / 2, 0, z), (w / 2, 0.05, z), (-w / 2, 0.05, z), 'case')
        p.quad((-w / 2, h - 0.05, z), (w / 2, h - 0.05, z), (w / 2, h, z), (-w / 2, h, z), 'case')
        p.quad((0.12, 0.05, z), (w / 2, 0.05, z), (w / 2, h - 0.05, z), (0.12, h - 0.05, z), 'case')
        p.quad((-w / 2, 0.05, z), (-w / 2 + 0.04, 0.05, z), (-w / 2 + 0.04, h - 0.05, z), (-w / 2, h - 0.05, z), 'case')
        # recessed grille
        zi = z - 0.03
        p.quad((-w / 2 + 0.04, 0.05, zi), (0.12, 0.05, zi), (0.12, h - 0.05, zi), (-w / 2 + 0.04, h - 0.05, zi), 'grille')
        for k in range(5):
            y = 0.07 + k * 0.085
            p.box(-0.1, y, zi + 0.012, 0.42, 0.012, 0.024, 'case', skip=('back',))
        # brackets
        for x in (-0.3, 0.3):
            p.beam((x, 0.0, 0.42), (x, -0.25, 0.0), 0.035, 'steel')
        # the drain pipe and the cable to the wall
        p.beam((0.3, 0.0, 0.1), (0.3, -0.4, 0.1), 0.025, 'grille', sides=3)
    else:
        p.box(0, 0, d / 2 + 0.02, w, h, d, 'case', skip=('back',))
        p.quad((-w / 2 + 0.04, 0.05, d + 0.025), (0.12, 0.05, d + 0.025), (0.12, h - 0.05, d + 0.025), (-w / 2 + 0.04, h - 0.05, d + 0.025), 'grille')
    return add(p)


# ------------------------------------------------------------------ bay window, one storey (x: width, y: height)
def bay(lod):
    p = Piece('bay.L%d' % lod)
    # in unit space: the front 0.6 of the width, the sides slanting back, 0.55 out; y from 0 to 1 (the game scales it to the storey)
    F, S, Dp = 0.3, 0.5, 0.55
    base, top = 0.0, 1.0
    gb, gt = 0.18, 0.86      # glass from-to (as a share of the height)
    plan = [(-S, 0.0), (-F, Dp), (F, Dp), (S, 0.0)]
    for k in range(3):
        (xa, za), (xb, zb) = plan[k], plan[k + 1]
        # the solid panel under the glass and the band over it
        p.quad((xa, base, za), (xb, base, zb), (xb, gb, zb), (xa, gb, za), 'woodPaint')
        p.quad((xa, gt, za), (xb, gt, zb), (xb, top, zb), (xa, top, za), 'woodPaint')
        # glass set back a little, with frames
        nx, nz = (zb - za), -(xb - xa)
        ln = math.hypot(nx, nz)
        ox, oz = -nx / ln * 0.03, -nz / ln * 0.03
        A, B = (xa + ox, gb, za + oz), (xb + ox, gb, zb + oz)
        C, Dd = (xb + ox, gt, zb + oz), (xa + ox, gt, za + oz)
        p.quad(A, B, C, Dd, 'glass')
        if lod == 0:
            # the reveal of the glass (top and bottom), mullions at the corners and mid front
            p.quad((xa, gb, za), (xb, gb, zb), B, A, 'woodPaint')
            p.quad(Dd, C, (xb, gt, zb), (xa, gt, za), 'woodPaint')
            for t in ((0.0, 0.5, 1.0) if k == 1 else (0.0, 1.0)):
                x = xa + (xb - xa) * t; z = za + (zb - za) * t
                p.beam((x, gb, z), (x, gt, z), 0.05, 'woodPaint')
            p.beam((xa + (xb - xa) * 0.0, gb + (gt - gb) * 0.72, za), (xb, gb + (gt - gb) * 0.72, zb), 0.035, 'woodPaint')
    # the sill under it (a ledge) and the roof over it (sloping back to the wall)
    pl = [(-S - 0.04, 0.0), (-F - 0.03, Dp + 0.05), (F + 0.03, Dp + 0.05), (S + 0.04, 0.0)]
    p.poly([(x, base, z) for (x, z) in pl], 'stone')
    roof = [(x, top, z) for (x, z) in pl]
    peak = [(-S - 0.04, top + 0.12, 0.0), (S + 0.04, top + 0.12, 0.0)]
    p.quad(roof[1], roof[2], (F * 0.6, top + 0.1, Dp * 0.35), (-F * 0.6, top + 0.1, Dp * 0.35), 'slate')
    p.poly([roof[0], roof[1], (-F * 0.6, top + 0.1, Dp * 0.35), peak[0]], 'slate')
    p.poly([roof[2], roof[3], peak[1], (F * 0.6, top + 0.1, Dp * 0.35)], 'slate')
    p.quad(peak[0], (-F * 0.6, top + 0.1, Dp * 0.35), (F * 0.6, top + 0.1, Dp * 0.35), peak[1], 'slate')
    for (xa, za), (xb, zb) in zip(pl, pl[1:]):
        p.quad((xa, top - 0.04, za), (xb, top - 0.04, zb), (xb, top, zb), (xa, top, za), 'woodPaint')
    return add(p)


# ------------------------------------------------------------------ shop front parts
def fascia(lod):
    # the frame of the sign board over a shop window (x: width; y 0..1 is the board, 3.45 to 4.6 m, which the
    # facade paints with the shop's name): a moulded cap over it and a ledge under it, standing out of the wall
    p = Piece('fascia.L%d' % lod)
    if lod == 0:
        extrude_open(p, [(0.0, 1.14), (0.22, 1.14), (0.25, 1.1), (0.21, 1.04), (0.15, 1.0), (0.0, 1.0)], -0.5, 0.5, 'trim')
        extrude_open(p, [(0.0, 0.0), (0.12, 0.0), (0.14, -0.03), (0.12, -0.07), (0.0, -0.07)], -0.5, 0.5, 'trim')
    else:
        p.box(0, 1.0, 0.1, 1.0, 0.12, 0.2, 'trim', skip=('back',))
        p.box(0, -0.06, 0.06, 1.0, 0.06, 0.12, 'trim', skip=('back',))
    return add(p)


def pilaster(lod):
    # between two shop windows (none): a pier 0.36 wide, 3.45 tall, with a base and a capital
    p = Piece('pilaster.L%d' % lod)
    p.box(0, 0.0, 0.06, 0.36, 3.45, 0.12, 'trim', skip=('back',))
    if lod == 0:
        p.box(0, 0.0, 0.09, 0.44, 0.45, 0.18, 'stone', skip=('back',))
        p.box(0, 3.25, 0.1, 0.46, 0.2, 0.2, 'trim', skip=('back',))
        p.box(0, 3.18, 0.085, 0.42, 0.07, 0.17, 'trim', skip=('back',))
    return add(p)


def riser(lod):
    # the stall riser under a shop window (x: width): a low panel with a moulded top
    p = Piece('riser.L%d' % lod)
    p.box(0, 0.0, 0.05, 1.0, 0.44, 0.1, 'dark', skip=('back',))
    if lod == 0:
        p.box(0, 0.44, 0.07, 1.0, 0.05, 0.14, 'trim', skip=('back',))
    return add(p)


def signbox(lod):
    # a blade sign standing out from the wall on a bracket (none): two lit faces, the frame round them
    p = Piece('signbox.L%d' % lod)
    w, h, t, z0 = 0.75, 0.85, 0.14, 0.25
    p.box(0, 0, z0 + w / 2, t, h, w, 'signLit', skip=())
    if lod == 0:
        p.box(0, h, z0 + w / 2, t + 0.04, 0.05, w + 0.04, 'dark')
        p.box(0, -0.05, z0 + w / 2, t + 0.04, 0.05, w + 0.04, 'dark')
        p.beam((0, h + 0.15, 0.0), (0, h + 0.15, z0 + w + 0.05), 0.04, 'iron')
        p.beam((0, h + 0.15, z0 + w * 0.6), (0, h + 0.03, z0 + w * 0.6), 0.025, 'iron')
        p.beam((0, h + 0.15, z0 + 0.1), (0, h + 0.03, z0 + 0.1), 0.025, 'iron')
        p.box(0, h - 0.25, 0.04, 0.2, 0.5, 0.08, 'iron', skip=('back',))
    else:
        p.box(0, h, z0 + w / 2 + 0.05, 0.04, 0.15, w + 0.1, 'iron')
    return add(p)


def awning(lod):
    # a canvas awning over a shop window (x: width): sloping, with a valance and the arms that hold it
    p = Piece('awning.L%d' % lod)
    D, H0, drop = 1.35, 0.55, 0.42
    p.quad((-0.5, H0 - drop, D), (0.5, H0 - drop, D), (0.5, H0, 0.0), (-0.5, H0, 0.0), 'render')       # top (tinted: stripes come from the colour)
    p.quad((0.5, H0 - drop, D), (-0.5, H0 - drop, D), (-0.5, H0, 0.0), (0.5, H0, 0.0), 'render')       # under
    # valance: a skirt round the front, scalloped on the near level
    p.quad((-0.5, H0 - drop - 0.22, D), (0.5, H0 - drop - 0.22, D), (0.5, H0 - drop, D), (-0.5, H0 - drop, D), 'render')
    p.quad((0.5, H0 - drop - 0.22, D), (-0.5, H0 - drop - 0.22, D), (-0.5, H0 - drop, D), (0.5, H0 - drop, D), 'render')
    for x in (-0.5, 0.5):
        p.poly([(x, H0, 0.0), (x, H0 - drop, D), (x, H0 - drop - 0.22, D)], 'render')
        p.poly([(x, H0 - drop - 0.22, D), (x, H0 - drop, D), (x, H0, 0.0)], 'render')
    if lod == 0:
        for x in (-0.47, 0.47):
            p.beam((x, H0 - drop - 0.02, D - 0.05), (x, H0 - 0.9, 0.0), 0.025, 'iron', sides=3)
        p.beam((-0.5, H0 - drop - 0.01, D - 0.02), (0.5, H0 - drop - 0.01, D - 0.02), 0.03, 'iron')
    return add(p)


# ------------------------------------------------------------------ entrance canopy (x: width)
def canopy(lod):
    p = Piece('canopy.L%d' % lod)
    D = 1.25
    p.box(0, 0.0, D / 2, 1.0, 0.16, D, 'trim', skip=('back',))
    if lod == 0:
        # a fascia lip round the front, a light under it, two tie rods up to the wall
        p.box(0, -0.06, D - 0.03, 1.0, 0.26, 0.06, 'trim', skip=('back',))
        p.quad((-0.15, -0.002, D * 0.45), (0.15, -0.002, D * 0.45), (0.15, -0.002, D * 0.25), (-0.15, -0.002, D * 0.25), 'lamp')
        for x in (-0.42, 0.42):
            p.beam((x, 0.16, D - 0.1), (x, 1.0, 0.0), 0.03, 'steel', sides=4)
    return add(p)


# ------------------------------------------------------------------ rooftop (xyz: a unit box stretched to the old box)
def roof_ac(lod):
    p = Piece('roofAc.L%d' % lod)
    # 1 x 1 x 1 at the size of the plain box it stands in for (a little over, so it covers it)
    s = 1.02
    p.box(0, 0.0, 0, s, 0.92, s, 'case', skip=('bottom',))
    if lod == 0:
        # louvred panels round the sides, a base frame, two fan guards on the top
        p.box(0, 0.0, 0, s + 0.03, 0.08, s + 0.03, 'grille', skip=('bottom', 'top'))
        for side in range(4):
            for k in range(5):
                y = 0.18 + k * 0.13
                if side == 0: p.box(0, y, s / 2 + 0.01, s * 0.8, 0.03, 0.02, 'grille', skip=('back',))
                if side == 1: p.box(0, y, -s / 2 - 0.01, s * 0.8, 0.03, 0.02, 'grille', skip=('front',))
                if side == 2: p.box(s / 2 + 0.01, y, 0, 0.02, 0.03, s * 0.8, 'grille', skip=('left',))
                if side == 3: p.box(-s / 2 - 0.01, y, 0, 0.02, 0.03, s * 0.8, 'grille', skip=('right',))
        for x in (-0.24, 0.24):
            p.cylinder(x, 0.92, 0, 0.21, 0.1, 'grille', seg=10, top=False)
            p.poly([(x + 0.19 * math.cos(k / 10 * math.tau), 0.95, 0.19 * math.sin(k / 10 * math.tau)) for k in reversed(range(10))], 'dark')
            p.beam((x - 0.2, 1.02, 0), (x + 0.2, 1.02, 0), 0.02, 'grille', sides=3)
            p.beam((x, 1.02, -0.2), (x, 1.02, 0.2), 0.02, 'grille', sides=3)
    else:
        for x in (-0.24, 0.24):
            p.cylinder(x, 0.92, 0, 0.21, 0.1, 'grille', seg=6, top=True)
    return add(p, wall=False)


def stairhouse(lod):
    # the stair house on a flat roof (xyz: the old 3.2 x 3.0 x 3.6 box, its door on +z): a parapet cap, a door with a canopy and a lamp, a vent
    p = Piece('stairhouse.L%d' % lod)
    p.box(0, 0.0, 0, 1.0, 1.0, 1.0, 'concrete', skip=('bottom',))
    if lod == 0:
        p.box(0, 1.0, 0, 1.04, 0.05, 1.04, 'stone', skip=('bottom',))
        p.box(0, 0.94, 0, 1.03, 0.06, 1.03, 'stone', skip=('top', 'bottom'))
        # the door (a leaf, a frame), its canopy and lamp
        p.box(0, 0.0, 0.505, 0.34, 0.68, 0.02, 'steel', skip=('back',))
        p.box(0, 0.0, 0.51, 0.04, 0.7, 0.025, 'dark', skip=('back',))
        p.box(0, 0.72, 0.56, 0.42, 0.03, 0.12, 'concrete', skip=('back',))
        p.box(0.28, 0.7, 0.51, 0.06, 0.06, 0.03, 'lamp', skip=('back',))
        p.box(-0.3, 1.0, -0.2, 0.12, 0.25, 0.12, 'galv')
    else:
        p.box(0, 0.0, 0.505, 0.34, 0.68, 0.02, 'steel', skip=('back',))
    return add(p, wall=False)


def water_tank(lod):
    # an old-style water tank on a steel stand (none, metres; the old box legs 2.6 x 2.4 x 2.6 and a drum of radius 1.7, 3.2 tall)
    p = Piece('waterTank.L%d' % lod)
    seg = 16 if lod == 0 else 8
    leg = 2.4
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.beam((sx * 1.15, 0.0, sz * 1.15), (sx * 1.1, leg, sz * 1.1), 0.14 if lod == 0 else 0.2, 'iron')
    if lod == 0:
        for (a, b) in [((-1.15, 0.3, -1.15), (1.13, 2.1, -1.12)), ((1.15, 0.3, -1.15), (-1.13, 2.1, -1.12)),
                       ((-1.15, 0.3, 1.15), (1.13, 2.1, 1.12)), ((1.15, 0.3, 1.15), (-1.13, 2.1, 1.12)),
                       ((-1.15, 0.3, -1.15), (-1.12, 2.1, 1.13)), ((-1.15, 0.3, 1.15), (-1.12, 2.1, -1.13)),
                       ((1.15, 0.3, -1.15), (1.12, 2.1, 1.13)), ((1.15, 0.3, 1.15), (1.12, 2.1, -1.13))]:
            p.beam(a, b, 0.05, 'iron')
        p.box(0, leg - 0.12, 0, 2.7, 0.14, 2.7, 'iron')
        # a ladder up the front
        for x in (-0.22, 0.22):
            p.beam((x, 0.0, 1.95), (x, leg + 3.3, 1.78), 0.04, 'iron')
        for k in range(1, 18):
            y = k * 0.33
            p.beam((-0.22, y, 1.95 - 0.17 * y / (leg + 3.3)), (0.22, y, 1.95 - 0.17 * y / (leg + 3.3)), 0.025, 'iron', sides=3)
    else:
        p.box(0, leg - 0.12, 0, 2.7, 0.14, 2.7, 'iron')
    # the drum of staves (wood) with iron hoops, and a cone roof with a little cap
    p.cylinder(0, leg, 0, 1.72, 3.25, 'wood', seg=seg, top=False, bottom=True)
    if lod == 0:
        for y in (0.35, 1.2, 2.05, 2.9):
            p.cylinder(0, leg + y, 0, 1.75, 0.07, 'iron', seg=seg, top=False)
    p.cone(0, leg + 3.25, 0, 1.85, 1.0, 'roofing', seg=seg)
    if lod == 0:
        p.cylinder(0, leg + 4.15, 0, 0.12, 0.25, 'iron', seg=6)
    return add(p, wall=False)


def vent(lod):
    # a turbine vent on a short stack (xyz over the old 0.55 x h x 0.55 box)
    p = Piece('vent.L%d' % lod)
    seg = 10 if lod == 0 else 6
    p.cylinder(0, 0.0, 0, 0.36, 0.78, 'galv', seg=seg, top=False)
    p.cylinder(0, 0.78, 0, 0.5, 0.14, 'galv', seg=seg, top=False, r2=0.56)
    if lod == 0:
        # the turbine: a bulb of vanes
        for k in range(12):
            a = k / 12 * math.tau
            x0, z0 = math.cos(a) * 0.36, math.sin(a) * 0.36
            x1, z1 = math.cos(a + 0.5) * 0.52, math.sin(a + 0.5) * 0.52
            p.quad((x0, 0.92, z0), (x1, 0.94, z1), (x1 * 0.6, 1.08, z1 * 0.6), (x0 * 0.6, 1.08, z0 * 0.6), 'galv')
        p.cone(0, 1.06, 0, 0.32, 0.12, 'galv', seg=seg)
    else:
        p.cone(0, 0.92, 0, 0.56, 0.2, 'galv', seg=seg)
    return add(p, wall=False)


def antenna(lod):
    # a mast with cross arms and a small dish (none, about 5 m)
    p = Piece('antenna.L%d' % lod)
    p.beam((0, 0, 0), (0, 5.0, 0), 0.08, 'steel', sides=4 if lod else 6)
    p.box(0, 0, 0, 0.5, 0.12, 0.5, 'concrete')
    for y, L in ((3.2, 1.4), (3.9, 1.1), (4.5, 0.8)):
        p.beam((-L / 2, y, 0), (L / 2, y, 0), 0.04, 'steel', sides=3)
        if lod == 0:
            for k in range(5):
                x = -L / 2 + k * L / 4
                p.beam((x, y, -0.25), (x, y, 0.25), 0.02, 'steel', sides=3)
    if lod == 0:
        # guy wires to three corners
        for a in (0.3, 2.4, 4.5):
            p.beam((0, 4.0, 0), (math.cos(a) * 2.2, 0.0, math.sin(a) * 2.2), 0.012, 'steel', sides=3)
        # the dish
        cx, cy = 0.0, 2.2
        n = 10
        rim = [(0.12, cy + 0.45 * math.cos(k / n * math.tau), 0.45 * math.sin(k / n * math.tau)) for k in range(n)]
        for k in range(n):
            j = (k + 1) % n
            p.poly([(0.32, cy, 0.0), rim[k], rim[j]], 'case')
            p.poly([(0.32, cy, 0.0), rim[j], rim[k]], 'case')
    return add(p, wall=False)


# ------------------------------------------------------------------ the petrol station
def petrol_canopy(lod):
    # the canopy deck (xyz: unit footprint, the game gives it the canopy's size; 1 m deep): a deep fascia band in
    # the brand colour with a white edge, lit panels under it
    p = Piece('petrolCanopy.L%d' % lod)
    p.box(0, 0.0, 0, 1.0, 0.75, 1.0, 'paintBand', skip=('bottom',))
    p.box(0, 0.75, 0, 1.01, 0.12, 1.01, 'whitePaint', skip=('bottom',))
    p.box(0, -0.06, 0, 1.01, 0.08, 1.01, 'whitePaint', skip=('top',))
    p.quad((-0.5, -0.0605, 0.5), (0.5, -0.0605, 0.5), (0.5, -0.0605, -0.5), (-0.5, -0.0605, -0.5), 'whitePaint')
    if lod == 0:
        # the soffit: rows of flush light panels
        for i in range(4):
            for j in range(2):
                x = -0.375 + i * 0.25; z = -0.25 + j * 0.5
                y = -0.062
                p.quad((x - 0.07, y, z + 0.12), (x + 0.07, y, z + 0.12), (x + 0.07, y, z - 0.12), (x - 0.07, y, z - 0.12), 'lamp')
    return add(p, wall=False)


def petrol_pump(lod):
    # a dispenser on its island (none, metres; the old island box 1.6 x 1.5 x 0.7 and its top): plinth, cabinet, screens, nozzles and hoses
    p = Piece('petrolPump.L%d' % lod)
    p.box(0, 0.0, 0, 1.9, 0.18, 0.95, 'concrete')          # the island kerb
    p.box(0, 0.18, 0, 1.1, 1.55, 0.6, 'case')               # the cabinet
    p.box(0, 1.73, 0, 1.2, 0.12, 0.68, 'paintBand')         # the brand-coloured head
    if lod == 0:
        for s in (-1, 1):
            z = s * 0.301
            # a screen and a key pad on each face
            p.quad((-0.3, 1.25, z), (0.3, 1.25, z), (0.3, 1.55, z), (-0.3, 1.55, z), 'screen') if s > 0 else p.quad((0.3, 1.25, z), (-0.3, 1.25, z), (-0.3, 1.55, z), (0.3, 1.55, z), 'screen')
            p.box(0.0, 0.95, s * 0.31, 0.3, 0.18, 0.02, 'dark')
            # three nozzles in their holders and the hoses hanging in loops
            for k, col in ((-0.38, 'dark'), (0.38, 'dark')):
                p.box(k, 0.8, s * 0.33, 0.1, 0.22, 0.06, col)
                p.beam((k, 1.2, s * 0.3), (k + 0.05, 0.5, s * 0.45), 0.035, 'rubber', sides=4)
                p.beam((k + 0.05, 0.5, s * 0.45), (k, 0.9, s * 0.38), 0.035, 'rubber', sides=4)
        # a bollard at each end of the island
        for x in (-0.85, 0.85):
            p.cylinder(x, 0.18, 0, 0.09, 0.8, 'paintRed', seg=8)
    return add(p, wall=False)


def kiosk_front(lod):
    # the petrol station shop's glass front (x: width; 3.4 m tall): a curtain of glass in a steel frame, a sliding door, a band over it
    p = Piece('kioskFront.L%d' % lod)
    p.frame_panel(-0.5, 0.5, 0.0, 3.0, 0.03, 0.06, 0.08, 'steel', 'glassLit', mullions=4 if lod == 0 else 2, transoms=1 if lod == 0 else 0)
    p.box(0, 3.0, 0.09, 1.0, 0.45, 0.18, 'whitePaint', skip=('back',))
    if lod == 0:
        # the door: two leaves set out a little, with handles
        p.box(0, 0.0, 0.09, 0.2, 2.3, 0.04, 'steel', skip=('back',))
        p.box(0, 2.25, 0.12, 0.24, 0.12, 0.1, 'dark', skip=('back',))
        p.box(0, 0.0, 0.05, 1.0, 0.12, 0.1, 'dark', skip=('back',))
    return add(p)


# ------------------------------------------------------------------ the special buildings
def cupola(lod):
    # a ventilator on a barn's ridge (none): a louvred box with a pyramid roof and a weather vane
    p = Piece('cupola.L%d' % lod)
    p.box(0, 0.0, 0, 1.4, 1.1, 1.4, 'paintRed')
    if lod == 0:
        for side in range(4):
            for k in range(4):
                y = 0.25 + k * 0.18
                if side == 0: p.box(0, y, 0.71, 1.0, 0.05, 0.04, 'whitePaint', skip=('back',))
                if side == 1: p.box(0, y, -0.71, 1.0, 0.05, 0.04, 'whitePaint', skip=('front',))
                if side == 2: p.box(0.71, y, 0, 0.04, 0.05, 1.0, 'whitePaint', skip=('left',))
                if side == 3: p.box(-0.71, y, 0, 0.04, 0.05, 1.0, 'whitePaint', skip=('right',))
        p.beam((0, 1.9, 0), (0, 2.8, 0), 0.04, 'iron')
        p.beam((-0.4, 2.6, 0), (0.4, 2.6, 0), 0.03, 'iron', sides=3)
        p.poly([(0.4, 2.7, 0), (0.15, 2.85, 0), (0.15, 2.55, 0)], 'iron')
        p.poly([(0.4, 2.7, 0), (0.15, 2.55, 0), (0.15, 2.85, 0)], 'iron')
    p.cone(0, 1.1, 0, 1.15, 0.85, 'slate', seg=4, rot=math.pi / 4)
    return add(p, wall=False)


def barn_door(lod):
    # a barn door with its frame and cross braces standing out of the boards (none; 3.3 x 3.5) and the track over it
    p = Piece('barnDoor.L%d' % lod)
    W, H = 3.3, 3.4
    p.box(0, H, 0.06, W + 0.6, 0.12, 0.12, 'whitePaint', skip=('back',))   # the track
    for x in (-W / 2, W / 2):
        p.box(x, 0, 0.04, 0.18, H, 0.08, 'whitePaint', skip=('back',))
    p.box(0, H - 0.18, 0.04, W, 0.18, 0.08, 'whitePaint', skip=('back',))
    p.box(0, 0.0, 0.04, W, 0.16, 0.08, 'whitePaint', skip=('back',))
    if lod == 0:
        for (a, b) in [((-W / 2 + 0.1, 0.16, 0.06), (0, H - 0.18, 0.06)), ((0, 0.16, 0.06), (W / 2 - 0.1, H - 0.18, 0.06)),
                       ((-W / 2 + 0.1, H - 0.18, 0.06), (0, 0.16, 0.06)), ((0, H - 0.18, 0.06), (W / 2 - 0.1, 0.16, 0.06))]:
            p.beam(a, b, 0.12, 'whitePaint')
        p.box(0, 0.16, 0.04, 0.12, H - 0.34, 0.08, 'whitePaint', skip=('back',))
    return add(p)


def steeple(lod):
    # a church steeple over the tower's top (none, centred on the tower, 4.4 m square): a belfry with louvred openings,
    # a cornice, an octagonal spire and a cross. Stands where the tower's two gables are.
    p = Piece('steeple.L%d' % lod)
    W = 4.6
    p.box(0, 0.0, 0, W, 0.4, W, 'stone')
    B = 3.6
    hgt = 3.4
    # four corner piers of the belfry
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.box(sx * (B / 2 - 0.35), 0.4, sz * (B / 2 - 0.35), 0.7, hgt, 0.7, 'woodPaint')
    # the louvres in each opening (dark slats)
    for side in range(4):
        for k in range(7 if lod == 0 else 2):
            y = 0.7 + k * (2.6 / (7 if lod == 0 else 2))
            if side == 0: p.box(0, y, B / 2 - 0.35, B - 1.4, 0.1 if lod == 0 else 1.2, 0.3, 'dark')
            if side == 1: p.box(0, y, -B / 2 + 0.35, B - 1.4, 0.1 if lod == 0 else 1.2, 0.3, 'dark')
            if side == 2: p.box(B / 2 - 0.35, y, 0, 0.3, 0.1 if lod == 0 else 1.2, B - 1.4, 'dark')
            if side == 3: p.box(-B / 2 + 0.35, y, 0, 0.3, 0.1 if lod == 0 else 1.2, B - 1.4, 'dark')
    p.box(0, 0.4, 0, B - 1.4, 0.3, B - 1.4, 'dark')
    # a cornice over the belfry
    p.box(0, 0.4 + hgt, 0, B + 0.5, 0.35, B + 0.5, 'woodPaint')
    p.box(0, 0.4 + hgt + 0.35, 0, B + 0.2, 0.2, B + 0.2, 'woodPaint')
    # the spire
    base = 0.4 + hgt + 0.55
    p.cone(0, base, 0, B / 2 * 1.05, 9.5, 'slate', seg=8, rot=math.pi / 8)
    # the cross
    top = base + 9.5
    p.box(0, top - 0.2, 0, 0.12, 1.6, 0.12, 'gold')
    p.box(0, top + 0.85, 0, 0.8, 0.12, 0.12, 'gold')
    return add(p, wall=False)


def hangar_rib(lod):
    # the hangar's door gantry: a steel beam over the sliding doors with posts at the ends and the door rollers (x: width)
    p = Piece('hangarGantry.L%d' % lod)
    p.box(0, 0.0, 0.25, 1.0, 0.6, 0.5, 'steel', skip=('back',))
    if lod == 0:
        p.box(0, -0.12, 0.45, 1.0, 0.12, 0.12, 'iron', skip=('back',))
        for k in range(9):
            x = -0.45 + k * 0.1125
            p.box(x, 0.1, 0.505, 0.008, 0.4, 0.01, 'iron', skip=('back',))
    return add(p)


def entrance_portico(lod):
    # a civic entrance (x: width 1 = 10 m; hospital and police): a deep flat canopy on round columns, a lit band, glass doors behind
    p = Piece('portico.L%d' % lod)
    D, H = 4.0, 3.6
    p.box(0, H, D / 2, 1.0, 0.5, D, 'whitePaint', skip=('back',))
    p.box(0, H + 0.5, D / 2, 1.0, 0.08, D, 'concrete', skip=('back', 'bottom'))
    seg = 10 if lod == 0 else 6
    for x in (-0.42, -0.14, 0.14, 0.42):
        p.cylinder(x, 0.0, D - 0.45, 0.025, H, 'whitePaint', seg=seg, top=False)
    if lod == 0:
        p.quad((-0.45, H - 0.002, D - 0.8), (0.45, H - 0.002, D - 0.8), (0.45, H - 0.002, D - 1.2), (-0.45, H - 0.002, D - 1.2), 'lamp')
        p.box(0, H + 0.08, D - 0.02, 1.0, 0.3, 0.04, 'lamp', skip=('back',))
        p.frame_panel(-0.25, 0.25, 0.0, 3.0, 0.05, 0.08, 0.08, 'steel', 'glassLit', mullions=3, transoms=1)
        p.box(0, 0.0, D / 2, 1.0, 0.12, D, 'concrete', skip=('back', 'bottom'))
    else:
        p.quad((-0.25, 0.0, 0.05), (0.25, 0.0, 0.05), (0.25, 3.0, 0.05), (-0.25, 3.0, 0.05), 'glassLit')
    return add(p)


# ------------------------------------------------------------------ landmarks (none, metres)
def clock_top(lod):
    # the Old Quarter clock tower's top (over its 7.8 m belfry block from 40.6 m): a balustrade, a lantern stage with
    # arches, a copper roof in two stages and a finial. Stands at the tower's centre, y = 0 at the belfry block's top.
    p = Piece('clockTop.L%d' % lod)
    W = 8.6
    seg = 12 if lod == 0 else 6
    # balustrade round the top of the block
    p.box(0, 0.0, 0, W, 0.25, W, 'stone')
    if lod == 0:
        for side in range(4):
            for k in range(13):
                t = -W / 2 + 0.35 + k * (W - 0.7) / 12
                x, z = (t, W / 2 - 0.15) if side == 0 else (t, -W / 2 + 0.15) if side == 1 else (W / 2 - 0.15, t) if side == 2 else (-W / 2 + 0.15, t)
                p.cylinder(x, 0.25, z, 0.08, 0.7, 'stone', seg=6, top=False)
    for (x0, z0, x1, z1) in [(-W / 2, W / 2 - 0.15, W / 2, W / 2 - 0.15), (-W / 2, -W / 2 + 0.15, W / 2, -W / 2 + 0.15)]:
        p.box(0, 0.95, z0, W, 0.18, 0.36, 'stone')
    p.box(W / 2 - 0.15, 0.95, 0, 0.36, 0.18, W, 'stone'); p.box(-W / 2 + 0.15, 0.95, 0, 0.36, 0.18, W, 'stone')
    # the lantern: an octagon of piers with arched openings, smaller than the block
    R = 2.6
    hgt = 4.2
    n = 8
    for k in range(n):
        a = (k + 0.5) / n * math.tau
        x, z = math.cos(a) * R, math.sin(a) * R
        p.box(x, 0.25, z, 0.5, hgt, 0.5, 'stone')
    if lod == 0:
        # arches between the piers: a curved head of short segments
        for k in range(n):
            a0 = (k + 0.5) / n * math.tau; a1 = (k + 1.5) / n * math.tau
            xa, za, xb, zb = math.cos(a0) * R, math.sin(a0) * R, math.cos(a1) * R, math.sin(a1) * R
            m = 5
            for i in range(m):
                t0, t1 = i / m, (i + 1) / m
                ya = 0.25 + hgt - 1.1 + math.sin(t0 * math.pi) * 0.7
                yb = 0.25 + hgt - 1.1 + math.sin(t1 * math.pi) * 0.7
                pa = (xa + (xb - xa) * t0, ya, za + (zb - za) * t0)
                pb = (xa + (xb - xa) * t1, yb, za + (zb - za) * t1)
                top = 0.25 + hgt
                p.quad(pa, pb, (pb[0], top, pb[2]), (pa[0], top, pa[2]), 'stone')
                p.quad(pb, pa, (pa[0], top, pa[2]), (pb[0], top, pb[2]), 'stone')
        # a bell inside
        p.cylinder(0, 1.6, 0, 0.9, 1.3, 'gold', seg=10, r2=0.5)
    p.cylinder(0, 0.25, 0, R * 0.5, 0.3, 'stone', seg=seg)
    # the roof: a drum, a dome-like cone in two stages, a finial with a ball and a vane
    y = 0.25 + hgt
    p.cylinder(0, y, 0, R + 0.45, 0.45, 'stone', seg=8)
    p.cylinder(0, y + 0.45, 0, R + 0.3, 1.6, 'copper', seg=seg, r2=R * 0.55)
    p.cylinder(0, y + 2.05, 0, R * 0.55, 1.4, 'copper', seg=seg, r2=0.18)
    p.cylinder(0, y + 3.45, 0, 0.12, 1.5, 'gold', seg=6)
    if lod == 0:
        p.cylinder(0, y + 3.7, 0, 0.32, 0.4, 'gold', seg=8, r2=0.3)
        p.beam((-0.7, y + 4.6, 0), (0.7, y + 4.6, 0), 0.05, 'gold', sides=3)
        p.beam((0, y + 4.6, -0.5), (0, y + 4.6, 0.5), 0.05, 'gold', sides=3)
    return add(p, wall=False)


def tower_crown(lod):
    # Meridian Tower's crown over its top block (w = 1, the game scales x and z to the block's width, y in metres):
    # a ring of tall fins round a lantern of glass, a lit band, a crown ring and the base of the mast.
    p = Piece('towerCrown.L%d' % lod)
    n = 16 if lod == 0 else 8
    H = 14.0
    for k in range(n):
        a = k / n * math.tau
        x, z = math.cos(a) * 0.5, math.sin(a) * 0.5
        x2, z2 = math.cos(a) * 0.36, math.sin(a) * 0.36
        # a fin: wide at the foot, narrowing to a point at the top, standing out from the lantern
        p.poly([(x2, 0.0, z2), (x, 0.0, z), (x * 0.82, H, z * 0.82), (x2 * 0.9, H + 2.5, z2 * 0.9)], 'gold')
        p.poly([(x2 * 0.9, H + 2.5, z2 * 0.9), (x * 0.82, H, z * 0.82), (x, 0.0, z), (x2, 0.0, z2)], 'gold')
    p.cylinder(0, 0.0, 0, 0.36, H, 'glassLit', seg=n, top=False, r2=0.3)
    p.cylinder(0, H, 0, 0.3, 0.8, 'lamp', seg=n, top=False, r2=0.3)
    p.cylinder(0, H + 0.8, 0, 0.32, 0.6, 'gold', seg=n, top=True, r2=0.2)
    if lod == 0:
        for y in (3.5, 7.0, 10.5):
            p.cylinder(0, y, 0, 0.365, 0.25, 'steel', seg=n, top=False, r2=0.36)
    return add(p, wall=False)


def pier_rail(lod):
    # a length of the pier's balustrade (x: length, 1 unit = 10 m): a timber top rail on turned posts, a lamp post in the middle
    p = Piece('pierRail.L%d' % lod)
    p.box(0, 1.0, 0, 1.0, 0.1, 0.16, 'woodPaint')
    if lod == 0:
        p.box(0, 0.45, 0, 1.0, 0.07, 0.08, 'woodPaint')
        for k in range(21):
            x = -0.5 + k * 0.05
            p.box(x, 0.0, 0, 0.012, 1.0, 0.1, 'woodPaint')
    else:
        for k in range(6):
            x = -0.5 + k * 0.2
            p.box(x, 0.0, 0, 0.012, 1.0, 0.1, 'woodPaint')
    return add(p, wall=False)


def terminal_fins(lod):
    # the terminal's sun fins: a row of vertical blades in front of its glass (x: 1 unit = 12 m, y: 1 unit = 16 m)
    p = Piece('terminalFins.L%d' % lod)
    n = 12 if lod == 0 else 6
    for k in range(n):
        x = -0.5 + (k + 0.5) / n
        p.box(x, 0.06, 0.6, 0.012, 0.86, 1.2, 'whitePaint')
    p.box(0, 0.92, 0.7, 1.0, 0.06, 1.4, 'whitePaint')
    return add(p)


def stadium_truss(lod):
    # a roof truss of the stadium's ring (none, about 12 m): a lattice girder over the top tier
    p = Piece('stadiumTruss.L%d' % lod)
    L, H = 11.0, 2.2
    p.beam((-L / 2, H, 0), (L / 2, H, 0), 0.25, 'steel')
    p.beam((-L / 2, 0, 0), (L / 2, 0, 0), 0.25, 'steel')
    k = 8 if lod == 0 else 3
    for i in range(k):
        x0 = -L / 2 + i * L / k
        x1 = x0 + L / k
        p.beam((x0, 0, 0), (x1, H, 0), 0.14, 'steel')
        if lod == 0: p.beam((x1, 0, 0), (x1, H, 0), 0.12, 'steel')
    return add(p, wall=False)


def cable(lod):
    # an overhead cable across a street (x: span; the sag is part of the shape): a thin flat ribbon, both faces
    p = Piece('cable.L%d' % lod)
    m = 10 if lod == 0 else 4
    sag = 0.6
    pts = [(-0.5 + i / m, -sag * 4 * (i / m) * (1 - i / m)) for i in range(m + 1)]
    for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
        p.quad((xa, ya - 0.02, 0), (xb, yb - 0.02, 0), (xb, yb + 0.02, 0), (xa, ya + 0.02, 0), 'dark')
        p.quad((xb, yb - 0.02, 0), (xa, ya - 0.02, 0), (xa, ya + 0.02, 0), (xb, yb + 0.02, 0), 'dark')
        p.quad((xa, ya, -0.02), (xb, yb, -0.02), (xb, yb, 0.02), (xa, ya, 0.02), 'dark')
        p.quad((xb, yb, -0.02), (xa, ya, -0.02), (xa, ya, 0.02), (xb, yb, 0.02), 'dark')
    return add(p, wall=False)


def bracket_lamp(lod):
    # a lamp on a wall bracket at a building's corner (none) with a glowing globe
    p = Piece('wallLamp.L%d' % lod)
    p.box(0, 0.0, 0.03, 0.14, 0.24, 0.06, 'iron', skip=('back',))
    p.beam((0, 0.12, 0.05), (0, 0.22, 0.45), 0.035, 'iron', sides=4)
    p.cylinder(0, 0.0, 0.45, 0.13, 0.22, 'lamp', seg=8 if lod == 0 else 5, r2=0.09)
    p.cone(0, 0.22, 0.45, 0.17, 0.1, 'iron', seg=8 if lod == 0 else 5)
    return add(p)


def pool_water(lod):
    # the water of a garden pool (xyz: a unit square, the game gives it the pool's size): one face up
    p = Piece('poolWater.L%d' % lod)
    p.quad((-0.5, 0.0, 0.5), (0.5, 0.0, 0.5), (0.5, 0.0, -0.5), (-0.5, 0.0, -0.5), 'water')
    return add(p, wall=False)


BUILDERS = [sill, lintel, cornice, coping, balcony_rail, balcony_glass, balcony_solid, fire_escape, fire_ladder, ac_wall, bay,
            fascia, pilaster, riser, signbox, awning, canopy, roof_ac, stairhouse, water_tank, vent, antenna,
            petrol_canopy, petrol_pump, kiosk_front, cupola, barn_door, steeple, hangar_rib, entrance_portico,
            clock_top, tower_crown, pier_rail, terminal_fins, stadium_truss, cable, bracket_lamp, pool_water]


def main():
    clear_scene()
    mat = kit_material()
    report = []
    for b in BUILDERS:
        for lod in (0, 1):
            b(lod)
    for p, wall in pieces:
        smooth = ()
        obj = build_object(p, wall=wall, smooth_mats=smooth)
        obj.data.materials.append(mat)
        report.append((p.name, p.tris()))
    os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT), export_format='GLB', use_selection=True, export_normals=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_materials='EXPORT',
                              export_yup=True, export_apply=False, export_extras=False, export_texcoords=False)
    tot = 0
    for n, t in report:
        print('%-22s %5d triangles' % (n, t))
        tot += t
    print('pieces: %d, triangles in all: %d, file: %s (%d bytes)' % (len(report), tot, OUT, os.path.getsize(OUT)))


main()
