# Small modelling library for the building kit (run inside Blender's Python module, bpy).
#
# Every piece is built as a list of faces with their own material numbers, then turned
# into one Blender mesh with two colour layers that the game reads per vertex:
#   COLOR_0  "Col": the surface colour with the ambient occlusion baked in (rgb)
#   COLOR_1  "Mat": r roughness, g metalness, b glow at night, a tint mask (1: the game
#            multiplies the colour by the building's own colour for that part)
#
# Kit space (what the game places): x along the wall, y up, z out of the wall; the wall
# is the plane z = 0 and the origin is the piece's foot on the wall, in the middle.
# Blender is z-up and the glTF exporter turns +z into +y and -y into +z, so a kit point
# (x, y, z) is written to Blender as (x, -z, y).

import math
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# ------------------------------------------------------------------ materials
# (colour rgb in sRGB 0..1, roughness, metalness, glow, tint mask)
M = {
    'stone':   ((0.80, 0.77, 0.70), 0.85, 0.0, 0.0, 0.0),
    'render':  ((0.92, 0.90, 0.86), 0.80, 0.0, 0.0, 1.0),     # takes the building's colour
    'trim':    ((0.95, 0.94, 0.90), 0.60, 0.0, 0.0, 1.0),     # frames, takes the frame colour
    'concrete':((0.62, 0.61, 0.58), 0.90, 0.0, 0.0, 0.0),
    'iron':    ((0.07, 0.075, 0.08), 0.55, 0.7, 0.0, 0.0),
    'steel':   ((0.62, 0.64, 0.66), 0.40, 0.8, 0.0, 0.0),
    'galv':    ((0.70, 0.72, 0.72), 0.45, 0.6, 0.0, 0.0),
    'case':    ((0.82, 0.83, 0.84), 0.50, 0.2, 0.0, 0.0),
    'grille':  ((0.20, 0.21, 0.22), 0.60, 0.4, 0.0, 0.0),
    'glass':   ((0.36, 0.45, 0.52), 0.12, 0.35, 0.08, 0.0),      # (the props' material has no sky to mirror: a sky-tinted glass, faintly bright)
    'glassLit':((0.55, 0.52, 0.42), 0.10, 0.30, 0.6, 0.0),    # a shop window glowing at night
    'wood':    ((0.42, 0.30, 0.20), 0.80, 0.0, 0.0, 0.0),
    'woodPaint':((0.88, 0.86, 0.80), 0.70, 0.0, 0.0, 1.0),
    'roofing': ((0.22, 0.23, 0.24), 0.90, 0.0, 0.0, 0.0),
    'copper':  ((0.28, 0.45, 0.40), 0.55, 0.4, 0.0, 0.0),
    'gold':    ((0.78, 0.62, 0.30), 0.35, 0.9, 0.0, 0.0),
    'dark':    ((0.12, 0.12, 0.13), 0.70, 0.0, 0.0, 0.0),
    'rubber':  ((0.05, 0.05, 0.05), 0.80, 0.0, 0.0, 0.0),
    'lamp':    ((1.00, 0.97, 0.88), 0.30, 0.0, 1.0, 0.0),     # a light panel
    'signLit': ((0.95, 0.95, 0.92), 0.40, 0.0, 0.8, 1.0),     # a sign box face: colour per building, lit at night
    'paintRed':((0.62, 0.10, 0.08), 0.55, 0.1, 0.0, 0.0),
    'paintBand':((0.90, 0.90, 0.88), 0.50, 0.2, 0.0, 1.0),    # the petrol canopy's band: the brand colour
    'screen':  ((0.05, 0.10, 0.12), 0.20, 0.3, 0.7, 0.0),
    'brick':   ((0.52, 0.30, 0.22), 0.90, 0.0, 0.0, 0.0),
    'slate':   ((0.25, 0.27, 0.30), 0.70, 0.1, 0.0, 0.0),
    'whitePaint': ((0.93, 0.93, 0.91), 0.55, 0.0, 0.0, 0.0),
    'clockFace': ((0.95, 0.93, 0.85), 0.50, 0.0, 0.9, 0.0),
    'water':   ((0.25, 0.72, 0.85), 0.04, 0.2, 0.25, 0.0),     # a pool lit from below at night (as the old pools field)
    # (the second kit, make_kit2.py: shop fronts, Art Deco details, rooftop plant, the Keys and the Everglades)
    'neon':    ((0.95, 0.95, 0.95), 0.30, 0.0, 1.0, 1.0),     # a neon tube: the colour per building, glowing at night
    'fabric':  ((0.90, 0.90, 0.90), 0.90, 0.0, 0.0, 1.0),     # awning canvas: the stripe colour per building
    'fabricWhite': ((0.92, 0.91, 0.86), 0.90, 0.0, 0.0, 0.0),
    'tin':     ((0.86, 0.87, 0.86), 0.45, 0.55, 0.0, 1.0),    # corrugated roofing: tinted to the roof's own colour (tin or rust)
    'weatherWood': ((0.55, 0.50, 0.44), 0.90, 0.0, 0.0, 0.0), # sun-greyed planks
    'deckWood': ((0.60, 0.48, 0.34), 0.85, 0.0, 0.0, 0.0),
    'piling':  ((0.36, 0.30, 0.24), 0.90, 0.0, 0.0, 0.0),
    'solar':   ((0.06, 0.10, 0.20), 0.15, 0.5, 0.0, 0.0),
    'rope':    ((0.80, 0.74, 0.60), 0.90, 0.0, 0.0, 0.0),
    'paintYellow': ((0.85, 0.68, 0.10), 0.50, 0.1, 0.0, 0.0),
}


class Piece:
    def __init__(self, name):
        self.name = name
        self.faces = []      # (list of kit points, material name)

    # -------------------------------------------------------------- primitives
    def quad(self, a, b, c, d, m):
        self.faces.append(([a, b, c, d], m))

    def poly(self, pts, m):
        self.faces.append((list(pts), m))

    def box(self, cx, y0, cz, w, h, d, m, skip=()):
        """An axis-aligned box: centre x, foot y0, centre z, size w (x) h (y) d (z). skip: faces left out ('back','bottom','top','front','left','right')."""
        x0, x1, y1, z0, z1 = cx - w / 2, cx + w / 2, y0 + h, cz - d / 2, cz + d / 2
        P = lambda x, y, z: (x, y, z)
        if 'front' not in skip: self.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), m)
        if 'back' not in skip: self.quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), m)
        if 'top' not in skip: self.quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), m)
        if 'bottom' not in skip: self.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), m)
        if 'right' not in skip: self.quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), m)
        if 'left' not in skip: self.quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), m)

    def boxp(self, a, b, m, skip=()):
        """A box between two corners."""
        self.box((a[0] + b[0]) / 2, min(a[1], b[1]), (a[2] + b[2]) / 2, abs(b[0] - a[0]), abs(b[1] - a[1]), abs(b[2] - a[2]), m, skip)

    def beam(self, p, q, t, m, sides=4):
        """A bar of square section t from point p to point q (rails, struts, stair stringers)."""
        p, q = Vector(p), Vector(q)
        ax = (q - p)
        L = ax.length
        if L < 1e-6: return
        ax.normalize()
        up = Vector((0, 1, 0)) if abs(ax.y) < 0.9 else Vector((1, 0, 0))
        u = ax.cross(up).normalized() * (t / 2)
        v = ax.cross(u).normalized() * (t / 2)
        ring = []
        for k in range(sides):
            a = (k + 0.5) / sides * math.tau
            ring.append(u * math.cos(a) * math.sqrt(2) + v * math.sin(a) * math.sqrt(2))
        for k in range(sides):
            r0, r1 = ring[k], ring[(k + 1) % sides]
            self.quad(tuple(p + r0), tuple(p + r1), tuple(q + r1), tuple(q + r0), m)

    def cylinder(self, cx, y0, cz, r, h, m, seg=12, top=True, bottom=False, r2=None):
        r2 = r if r2 is None else r2
        pts0 = [(cx + r * math.cos(k / seg * math.tau), y0, cz + r * math.sin(k / seg * math.tau)) for k in range(seg)]
        pts1 = [(cx + r2 * math.cos(k / seg * math.tau), y0 + h, cz + r2 * math.sin(k / seg * math.tau)) for k in range(seg)]
        for k in range(seg):
            j = (k + 1) % seg
            self.quad(pts0[j], pts0[k], pts1[k], pts1[j], m)
        if top and r2 > 1e-4: self.poly(list(reversed(pts1)), m)
        if bottom: self.poly(pts0, m)

    def cone(self, cx, y0, cz, r, h, m, seg=12, rot=0.0):
        apex = (cx, y0 + h, cz)
        pts = [(cx + r * math.cos(k / seg * math.tau + rot), y0, cz + r * math.sin(k / seg * math.tau + rot)) for k in range(seg)]
        for k in range(seg):
            j = (k + 1) % seg
            self.poly([pts[j], pts[k], apex], m)

    def extrude_x(self, prof, x0, x1, m, caps=True, mats=None):
        """A profile in the (z, y) plane (list of (z, y), counter-clockwise seen from +x) extruded from x0 to x1: cornices, sills, copings."""
        n = len(prof)
        for k in range(n - 1 if not caps else n):
            a, b = prof[k], prof[(k + 1) % n]
            mm = mats[k] if mats else m
            self.quad((x0, a[1], a[0]), (x0, b[1], b[0]), (x1, b[1], b[0]), (x1, a[1], a[0]), mm)
        if caps:
            self.poly([(x1, y, z) for (z, y) in prof], m)
            self.poly([(x0, y, z) for (z, y) in reversed(prof)], m)

    def frame_panel(self, x0, x1, y0, y1, z, bar, depth, m_frame, m_fill, mullions=0, transoms=0):
        """A glazed panel: glass at z, a frame of square bars round it and mullions/transoms, the bars standing out by depth."""
        self.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), m_fill)
        b = bar
        zz = z + depth / 2
        self.box((x0 + x1) / 2, y0, zz, x1 - x0, b, depth, m_frame, skip=('back',))
        self.box((x0 + x1) / 2, y1 - b, zz, x1 - x0, b, depth, m_frame, skip=('back',))
        self.box(x0 + b / 2, y0 + b, zz, b, y1 - y0 - 2 * b, depth, m_frame, skip=('back', 'top', 'bottom'))
        self.box(x1 - b / 2, y0 + b, zz, b, y1 - y0 - 2 * b, depth, m_frame, skip=('back', 'top', 'bottom'))
        for k in range(1, mullions + 1):
            x = x0 + (x1 - x0) * k / (mullions + 1)
            self.box(x, y0 + b, zz, b * 0.8, y1 - y0 - 2 * b, depth * 0.8, m_frame, skip=('back', 'top', 'bottom'))
        for k in range(1, transoms + 1):
            y = y0 + (y1 - y0) * k / (transoms + 1)
            self.box((x0 + x1) / 2, y - b * 0.4, zz, x1 - x0 - 2 * b, b * 0.8, depth * 0.8, m_frame, skip=('back', 'left', 'right'))

    def tris(self):
        return sum(len(f[0]) - 2 for f in self.faces)


# ------------------------------------------------------------------ to Blender
def build_object(piece, wall=True, ao_rays=24, ao_dist=0.6, smooth_mats=()):
    """Makes the Blender object of a piece, with its two colour layers and the occlusion baked in.
    wall: the wall plane z = 0 occludes too (a piece that hangs on a wall darkens next to it)."""
    me = bpy.data.meshes.new(piece.name)
    bm = bmesh.new()
    vmap = {}

    def V(p):
        key = (round(p[0], 5), round(p[1], 5), round(p[2], 5))
        v = vmap.get(key)
        if v is None:
            v = bm.verts.new((p[0], -p[2], p[1]))
            vmap[key] = v
        return v

    fm = []
    for pts, m in piece.faces:
        vs = [V(p) for p in pts]
        # drop repeated corners (degenerate faces)
        uniq = []
        for v in vs:
            if not uniq or uniq[-1] is not v: uniq.append(v)
        if len(uniq) > 2 and uniq[0] is uniq[-1]: uniq.pop()
        if len(uniq) < 3 or len(set(uniq)) < 3: continue
        try:
            f = bm.faces.new(uniq)
        except ValueError:
            continue        # (the same face twice)
        f.smooth = m in smooth_mats
        fm.append((f, m))
    bm.normal_update()
    # the occlusion: rays from every face corner over its hemisphere against the piece (and the wall)
    tree = BVHTree.FromBMesh(bm)
    dirs = []
    golden = math.pi * (3 - math.sqrt(5))
    for k in range(ao_rays):
        yk = 1 - (k + 0.5) / ao_rays
        r = math.sqrt(1 - yk * yk)
        dirs.append(Vector((math.cos(golden * k) * r, math.sin(golden * k) * r, yk)))
    col = bm.loops.layers.float_color.new('Col')
    mat = bm.loops.layers.float_color.new('Mat')
    for f, m in fm:
        n = f.normal
        t = n.orthogonal().normalized()
        b = n.cross(t)
        base, rough, metal, glow, tint = M[m]
        for loop in f.loops:
            p = loop.vert.co
            # a point a little inside the face from the corner, so the corner's own edges do not hit
            q = p + (f.calc_center_median() - p) * 0.08 + n * 0.004
            hit = 0.0
            for d0 in dirs:
                d = t * d0.x + b * d0.y + n * d0.z
                loc, _, _, dist = tree.ray_cast(q, d, ao_dist)
                occ = loc is not None
                # the wall: Blender's y = 0 plane, the piece in front of it at y < 0 (kit z > 0)
                if not occ and wall and d.y > 1e-4 and q.y < 0:
                    tw = -q.y / d.y
                    if tw < ao_dist: occ = True
                if occ: hit += d0.z
            ao = 1.0 - 0.75 * hit / sum(dd.z for dd in dirs)
            if m in ('lamp', 'glassLit', 'signLit', 'screen', 'clockFace', 'water'): ao = max(ao, 0.85)
            if m == 'glass': ao = max(ao, 0.7)
            lin = [srgb_to_lin(c) * ao for c in base]
            loop[col] = (lin[0], lin[1], lin[2], 1.0)
            loop[mat] = (rough, metal, glow, tint)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(piece.name, me)
    bpy.context.scene.collection.objects.link(obj)
    if not smooth_mats:
        pass
    return obj


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def clear_scene():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)


def kit_material():
    mat = bpy.data.materials.new('kit')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Col'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    return mat
