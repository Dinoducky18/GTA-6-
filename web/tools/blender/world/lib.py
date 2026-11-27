"""Shared helpers for the world-model generators (street furniture and trees).

Run inside Blender's Python (the `bpy` module, headless). Everything is authored in the
game's own axes (x right, y up, z towards the road / the front) in metres, with an
origin at the foot of the thing; the meshes are turned into Blender's axes only when an
object is made, so that the glTF exporter's y-up conversion brings them back exactly.

A model is a list of parts added to one bmesh, each face carrying a material index
into the generator's palette. A material is (sRGB hex colour, roughness, metalness,
emissive 0..1, paint mask 0/1): the game reads those five numbers from the exported
glTF material (base colour, roughness, metallic, emissive strength, and the name for
the paint mask) and turns them into its own per-vertex colour and material hints, so
every model draws with the one shared prop material (no new shader programs).

Ambient occlusion is baked into the vertex colours by casting rays against the model
itself (and the ground for things standing on it): crevices, the underside of a roof,
the foot of a post come out darker at no cost in the game.
"""

import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

# game axes -> Blender axes (x, y, z) -> (x, -z, y)
G2B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(h):
    return tuple(srgb_to_linear(((h >> s) & 255) / 255.0) for s in (16, 8, 0))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


class Palette:
    """Named materials shared by every model of one file."""

    def __init__(self):
        self.mats = {}
        self.order = []

    def add(self, name, hexcol, rough=0.6, metal=0.0, emit=0.0, paint=0):
        self.mats[name] = (hexcol, rough, metal, emit, paint)
        self.order.append(name)

    def blender(self, name):
        full = name + ('__paint' if self.mats[name][4] else '')
        m = bpy.data.materials.get(full)
        if m:
            return m
        hexcol, rough, metal, emit, paint = self.mats[name]
        m = bpy.data.materials.new(full)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        col = hex_rgb(hexcol)
        bsdf.inputs['Base Color'].default_value = (*col, 1.0)
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
        m['hint'] = [float(paint), float(rough), float(metal), float(emit)]   # read by the game (glTF extras)
        if emit > 0:
            bsdf.inputs['Emission Color'].default_value = (*col, 1.0)
            bsdf.inputs['Emission Strength'].default_value = emit
        return m


class Model:
    """One mesh in the making: parts are added in game axes."""

    def __init__(self, name, pal):
        self.name = name
        self.pal = pal
        self.bm = bmesh.new()
        self.mat_index = {}
        self.no_ao = set()          # material names that are not darkened (lamps, lenses)
        self.extras = {}

    def mi(self, mat):
        if mat not in self.mat_index:
            self.mat_index[mat] = len(self.mat_index)
        return self.mat_index[mat]

    def _take(self, geom_verts, mat, smooth):
        faces = set()
        for v in geom_verts:
            for f in v.link_faces:
                faces.add(f)
        i = self.mi(mat)
        for f in faces:
            f.material_index = i
            f.smooth = smooth
        return faces

    def _new_verts(self, fn):
        before = set(self.bm.verts)
        fn()
        self.bm.verts.ensure_lookup_table()
        return [v for v in self.bm.verts if v not in before]

    # ------------------------------------------------------------------ primitives
    def box(self, w, h, d, at, mat, rot=(0, 0, 0), bevel=0.0, smooth=False):
        """A box of size w x h x d centred at `at`."""
        bm = self.bm
        def make():
            r = bmesh.ops.create_cube(bm, size=1.0)
            vs = r['verts']
            bmesh.ops.scale(bm, vec=Vector((w, h, d)), verts=vs)
            if bevel > 0:
                edges = list({e for v in vs for e in v.link_edges})
                bmesh.ops.bevel(bm, geom=vs + edges, offset=bevel, segments=1, affect='EDGES', profile=0.5)
        vs = self._new_verts(make)
        M = Matrix.Translation(Vector(at)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=M, verts=vs)
        self._take(vs, mat, smooth)
        return vs

    def lathe(self, profile, seg, mat, at=(0, 0, 0), rot=(0, 0, 0), smooth=True, cap_top=True, cap_bottom=True, scale=(1, 1, 1)):
        """A solid of revolution round the y axis: profile [(radius, y), ...] from the bottom up."""
        bm = self.bm
        rings = []
        made = []
        for (r, y) in profile:
            ring = []
            for k in range(seg):
                a = 2 * math.pi * k / seg
                if r <= 1e-6:
                    ring = [bm.verts.new((0, y, 0))]
                    break
                ring.append(bm.verts.new((math.cos(a) * r, y, math.sin(a) * r)))
            rings.append(ring)
            made.extend(ring)
        for a, b in zip(rings, rings[1:]):
            if len(a) == 1 and len(b) == 1:
                continue
            for k in range(seg):
                k2 = (k + 1) % seg
                if len(a) == 1:
                    bm.faces.new((a[0], b[k2], b[k]))
                elif len(b) == 1:
                    bm.faces.new((a[k], a[k2], b[0]))
                else:
                    bm.faces.new((a[k], a[k2], b[k2], b[k]))
        if cap_bottom and len(rings[0]) > 2:
            bm.faces.new(list(rings[0]))
        if cap_top and len(rings[-1]) > 2:
            bm.faces.new(list(reversed(rings[-1])))
        M = Matrix.Translation(Vector(at)) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1.0))
        bmesh.ops.transform(bm, matrix=M, verts=made)
        self._take(made, mat, smooth)
        return made

    def cyl(self, r0, r1, h, seg, at, mat, rot=(0, 0, 0), smooth=True, caps=True):
        """A (tapered) cylinder standing on `at` (bottom centre) along local +y."""
        return self.lathe([(r0, 0), (r1, h)], seg, mat, at=at, rot=rot, smooth=smooth, cap_top=caps, cap_bottom=caps)

    def sphere(self, r, at, mat, seg=10, rings=6, scale=(1, 1, 1), half=False, rot=(0, 0, 0)):
        prof = []
        n = rings
        lo = 0 if half else -math.pi / 2
        for i in range(n + 1):
            a = lo + (math.pi / 2 - lo) * i / n
            prof.append((math.cos(a) * r, math.sin(a) * r))
        return self.lathe(prof, seg, mat, at=at, rot=rot, scale=scale, cap_bottom=half, cap_top=False)

    def tube(self, pts, radius, seg, mat, caps=True, smooth=True):
        """A tube along a polyline [(x, y, z), ...]; radius a number or a list per point."""
        bm = self.bm
        pts = [Vector(p) for p in pts]
        rad = radius if isinstance(radius, (list, tuple)) else [radius] * len(pts)
        made, rings = [], []
        # parallel transport of a frame along the line
        t0 = (pts[1] - pts[0]).normalized()
        ref = Vector((0, 1, 0)) if abs(t0.y) < 0.9 else Vector((1, 0, 0))
        n = t0.cross(ref).normalized()
        prev_t = t0
        for i, p in enumerate(pts):
            if i == 0:
                t = t0
            elif i == len(pts) - 1:
                t = (pts[i] - pts[i - 1]).normalized()
            else:
                t = ((pts[i] - pts[i - 1]).normalized() + (pts[i + 1] - pts[i]).normalized()).normalized()
            axis = prev_t.cross(t)
            if axis.length > 1e-6:
                ang = prev_t.angle(t)
                n = Matrix.Rotation(ang, 3, axis.normalized()) @ n
            prev_t = t
            b = t.cross(n).normalized()
            ring = []
            for k in range(seg):
                a = 2 * math.pi * k / seg
                ring.append(bm.verts.new(p + (n * math.cos(a) + b * math.sin(a)) * rad[i]))
            rings.append(ring)
            made.extend(ring)
        for a, c in zip(rings, rings[1:]):
            for k in range(seg):
                k2 = (k + 1) % seg
                bm.faces.new((a[k], a[k2], c[k2], c[k]))
        if caps:
            bm.faces.new(list(reversed(rings[0])))
            bm.faces.new(list(rings[-1]))
        bmesh.ops.recalc_face_normals(bm, faces=list({f for v in made for f in v.link_faces}))
        self._take(made, mat, smooth)
        return made

    def quad(self, corners, mat, two_sided=False):
        bm = self.bm
        vs = [bm.verts.new(c) for c in corners]
        bm.faces.new(vs)
        if two_sided:
            vs2 = [bm.verts.new(c) for c in reversed(corners)]
            bm.faces.new(vs2)
            vs += vs2
        self._take(vs, mat, False)
        return vs

    # ------------------------------------------------------------------ finishing
    def tris(self):
        return sum(len(f.verts) - 2 for f in self.bm.faces)

    def finish(self, ground=True, ao_dist=1.2, ao_rays=24, ao_strength=0.85, seed=1, collection=None):
        """Bake the occlusion into a colour layer, turn into Blender axes, make the object."""
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.normal_update()
        tree = BVHTree.FromBMesh(bm)
        rng = random.Random(seed)
        dirs = []
        for i in range(ao_rays):          # cosine-weighted directions round +z, rotated per sample
            u, v = (i + 0.5) / ao_rays, rng.random()
            r, a = math.sqrt(u), 2 * math.pi * v
            dirs.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - u)))))
        layer = bm.loops.layers.float_color.new('Color')
        skip = {self.mat_index[m] for m in self.no_ao if m in self.mat_index}
        cache = {}
        for f in bm.faces:
            for loop in f.loops:
                if f.material_index in skip:
                    loop[layer] = (1, 1, 1, 1)
                    continue
                nrm = loop.vert.normal if f.smooth else f.normal
                key = (loop.vert.index, round(nrm.x, 2), round(nrm.y, 2), round(nrm.z, 2))
                if key not in cache:
                    p = loop.vert.co + nrm * 0.004
                    rot = nrm.to_track_quat('Z', 'Y').to_matrix()
                    hit = 0.0
                    for d in dirs:
                        wd = rot @ d
                        loc, _, _, dist = tree.ray_cast(p, wd, ao_dist)
                        if loc is not None:
                            hit += 1.0 - (dist / ao_dist) ** 2
                        elif ground and wd.y < -0.05:
                            t = -p.y / wd.y
                            if t < ao_dist:
                                hit += 1.0 - (t / ao_dist) ** 2
                    occ = hit / len(dirs)
                    cache[key] = max(0.25, 1.0 - ao_strength * occ)
                k = cache[key]
                loop[layer] = (k, k, k, 1.0)
        bmesh.ops.transform(bm, matrix=G2B, verts=bm.verts)
        bm.normal_update()
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me)
        bm.free()
        for name, i in sorted(self.mat_index.items(), key=lambda kv: kv[1]):
            me.materials.append(self.pal.blender(name))
        ob = bpy.data.objects.new(self.name, me)
        for k, v in self.extras.items():
            ob[k] = v
        (collection or bpy.context.scene.collection).objects.link(ob)
        if me.color_attributes:
            me.color_attributes.active_color = me.color_attributes[0]
            me.color_attributes.render_color_index = 0
        return ob


def export(path):
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_apply=True,
        export_texcoords=False, export_normals=True, export_materials='EXPORT',
        export_vertex_color='ACTIVE', export_all_vertex_colors=False,
        export_extras=True, export_image_format='NONE', use_selection=False,
    )
