# The modelled vehicles that are not grown by the car generator: the police helicopter,
# the light aircraft and the centre-console boat; and (round 10) the jet ski, the party
# pontoon, the sport-fishing yacht, the sloop, the flats skiff and the motor yacht.
# Original designs made from script with Blender's Python module (bpy), headless:
#
#   python build_vehicles.py <out dir> [heli,lightplane,boat]
#   python build_vehicles.py <out dir> jetski,pontoon,sportfish,sailboat,skiff,cruiser
#
# Each vehicle is written as <out>/<name>.glb with three levels of detail: nodes named
# LOD0_<part>, LOD1_<part>, LOD2_<part>. Parts: `body` (everything that does not move),
# and for the helicopter `rotor` and `tailrotor`, for the aircraft `prop` (each node's
# origin is its hub). The game (src/vehicles/vehglb.js) turns every mesh into the vertex
# format of the one car material: the MATERIAL NAME says what a surface is (PAINT takes
# the vehicle's paint, GLASS, CHROME, RUBBER, TRIM, GLOW_R / GLOW_G / GLOW_W lamps that
# are always lit, SIREN_R / SIREN_B flashing lamps, LAMP_HEAD ...) and its base colour is
# the colour; the vertex colour (COLOR_0) is ambient occlusion baked here with Cycles.
#
# Coordinates: everything is written in the game's frame (x to the left, y up, z to the
# nose) through g(); the glTF exporter turns Blender's z-up into glTF's y-up.
import bpy, bmesh, sys, os, math
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
OUT = args[0] if args else '.'
WANT = (args[1] if len(args) > 1 else 'heli,lightplane,boat').split(',')
os.makedirs(OUT, exist_ok=True)

def g(x, y, z):
    """game (x left, y up, z forward) -> Blender (x, y, z up) such that glTF gets back x, y, z"""
    return Vector((x, -z, y))

# ------------------------------------------------------------------ materials
MATS = {
    # name: (base colour, roughness, metalness)
    'PAINT': ((1, 1, 1), 0.3, 0.4),
    'WHITE': ((0.92, 0.93, 0.95), 0.35, 0.1),
    'ACCENT': ((0.11, 0.3, 0.85), 0.35, 0.2),
    'NAVY': ((0.03, 0.06, 0.16), 0.35, 0.3),
    'BOTTOM': ((0.06, 0.09, 0.16), 0.6, 0.0),
    'TRIM': ((0.05, 0.05, 0.055), 0.55, 0.1),
    'PLASTIC': ((0.12, 0.12, 0.13), 0.45, 0.2),
    'CHROME': ((0.85, 0.86, 0.88), 0.08, 1.0),
    'METAL': ((0.55, 0.56, 0.58), 0.35, 0.9),
    'RUBBER': ((0.03, 0.03, 0.03), 0.9, 0.0),
    'CLOTH': ((0.09, 0.09, 0.1), 0.95, 0.0),
    'CUSHION': ((0.85, 0.83, 0.78), 0.7, 0.0),
    'DECK': ((0.78, 0.78, 0.76), 0.8, 0.0),
    'GLASS': ((0.1, 0.13, 0.16), 0.05, 0.9),
    'GLOW_R': ((1.0, 0.1, 0.08), 0.2, 0.0),
    'GLOW_G': ((0.1, 1.0, 0.25), 0.2, 0.0),
    'GLOW_W': ((1.0, 0.98, 0.92), 0.2, 0.0),
    'SIREN_R': ((1.0, 0.1, 0.1), 0.2, 0.0),
    'SIREN_B': ((0.15, 0.3, 1.0), 0.2, 0.0),
    'LAMP_HEAD': ((1.0, 0.97, 0.88), 0.1, 0.5),
    # (round 10, the boats of the Keys and the harbour)
    'TEAK': ((0.42, 0.25, 0.12), 0.7, 0.0),
    'CANVAS': ((0.09, 0.17, 0.3), 0.9, 0.0),
    'ALU': ((0.74, 0.76, 0.79), 0.32, 0.85),
}

def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    c, r, me = MATS[name]
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = r
    b.inputs['Metallic'].default_value = me
    m.diffuse_color = (*c, 1)
    return m

# ------------------------------------------------------------------ building blocks
class Part:
    """a bmesh with materials picked per face"""
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.mats = []
    def mat(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)
    def obj(self, smooth=True):
        me = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        for n in self.mats:
            me.materials.append(material(n))
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        for p in me.polygons:
            p.use_smooth = smooth
        return ob

def ring(cx, cy, z, w, h, e, n, x0=0.0):
    pts = []
    for k in range(n):
        a = 2 * math.pi * k / n
        c, s = math.cos(a), math.sin(a)
        x = cx + (w / 2) * math.copysign(abs(c) ** (2 / e), c)
        y = cy + (h / 2) * math.copysign(abs(s) ** (2 / e), s)
        pts.append((x, y, z))
    return pts

def refine(S, k=2):
    """more sections between the given ones (Catmull-Rom through every number of each)"""
    out = []
    for i in range(len(S) - 1):
        a, b = S[max(0, i - 1)], S[i]
        c, d = S[i + 1], S[min(len(S) - 1, i + 2)]
        for j in range(k + 1):
            if j == 0:
                out.append(b); continue
            t = j / (k + 1)
            out.append(tuple(0.5 * ((2 * b[m]) + (-a[m] + c[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (-a[m] + 3 * b[m] - 3 * c[m] + d[m]) * t ** 3) for m in range(len(b))))
    out.append(S[-1])
    return out

def loft(part, rings, pick, cap0=True, cap1=True):
    """bridge rings of points (game coords) in order; pick(centre, normal) -> material name"""
    bm = part.bm
    vs = [[bm.verts.new(g(*p)) for p in r] for r in rings]
    n = len(rings[0])
    faces = []
    around = {}
    for i in range(len(vs) - 1):
        for k in range(n):
            k2 = (k + 1) % n
            f = bm.faces.new((vs[i][k], vs[i][k2], vs[i + 1][k2], vs[i + 1][k]))
            faces.append(f)
            around[f] = 360.0 * (k + 0.5) / n
    if cap0:
        faces.append(bm.faces.new(list(reversed(vs[0]))))
    if cap1:
        faces.append(bm.faces.new(vs[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    for f in faces:
        c = f.calc_center_median()
        gc = (c.x, c.z, -c.y)
        # ANGLE: where the face is round the section (0 the left side, 90 the top, 180 the right,
        # 270 the bottom), so that windows and stripes can follow the grid instead of stepping across it
        ANGLE[0] = around.get(f, -1.0)
        f.material_index = part.mat(pick(gc, f.normal))
    return faces

ANGLE = [0.0]

def tube(part, path, r, matname, seg=8, caps=True):
    rings = []
    up = Vector((0, 0, 1))
    P = [g(*p) for p in path]
    for i, p in enumerate(P):
        a, b = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]
        t = (b - a).normalized()
        u = up - t * up.dot(t)
        if u.length < 1e-3:
            u = Vector((1, 0, 0)) - t * t.x
        u.normalize()
        v = t.cross(u)
        rr = r[i] if isinstance(r, (list, tuple)) else r
        rings.append([p + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * rr for k in range(seg)])
    bm = part.bm
    vs = [[bm.verts.new(q) for q in rg] for rg in rings]
    faces = []
    mi = part.mat(matname)
    for i in range(len(vs) - 1):
        for k in range(seg):
            k2 = (k + 1) % seg
            faces.append(bm.faces.new((vs[i][k], vs[i][k2], vs[i + 1][k2], vs[i + 1][k])))
    if caps:
        faces.append(bm.faces.new(list(reversed(vs[0]))))
        faces.append(bm.faces.new(vs[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    for f in faces:
        f.material_index = mi
    return faces

def box(part, cx, cy, cz, sx, sy, sz, matname, rot=None):
    """a box in game coords; rot (rx, ry, rz) in radians about its centre"""
    bm = part.bm
    res = bmesh.ops.create_cube(bm, size=1.0)
    vs = res['verts']
    M = Matrix.Diagonal((sx, sz, sy, 1.0))
    if rot:
        rx, ry, rz = rot
        # game axes -> Blender axes: x->x, y->z, z->-y
        R = Matrix.Rotation(rz, 4, Vector((0, -1, 0))) @ Matrix.Rotation(ry, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X')
        M = R @ M
    bmesh.ops.transform(bm, matrix=Matrix.Translation(g(cx, cy, cz)) @ M, verts=vs)
    mi = part.mat(matname)
    fs = list({f for v in vs for f in v.link_faces})
    for f in fs:
        f.material_index = mi
    return fs

def cylinder(part, c, axis, r, length, matname, seg=16, r2=None, capmat=None):
    """a cylinder (or cone with r2) centred at c (game), along axis 'x' 'y' or 'z'"""
    r2 = r if r2 is None else r2
    rings = []
    for end, rr in ((-0.5, r), (0.5, r2)):
        rg = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            u, v = math.cos(a) * rr, math.sin(a) * rr
            if axis == 'x':
                p = (c[0] + end * length, c[1] + u, c[2] + v)
            elif axis == 'y':
                p = (c[0] + u, c[1] + end * length, c[2] + v)
            else:
                p = (c[0] + u, c[1] + v, c[2] + end * length)
            rg.append(p)
        rings.append(rg)
    fs = loft(part, rings, lambda gc, n: matname)
    if capmat:
        fs[-1].material_index = part.mat(capmat)
    return fs

def wing(part, x0, x1, y0, y1, zle0, zle1, c0, c1, t0, t1, pick, n=10):
    """a tapered surface along x (from root x0 to tip x1): leading edge z, chord, thickness"""
    rings = []
    steps = 6
    for i in range(steps + 1):
        f = i / steps
        x = x0 + (x1 - x0) * f
        y = y0 + (y1 - y0) * f
        zle = zle0 + (zle1 - zle0) * f
        ch = c0 + (c1 - c0) * f
        th = t0 + (t1 - t0) * f
        rg = []
        for k in range(n):
            a = 2 * math.pi * k / n
            # an airfoil-ish section: round nose forward, thin tail
            u = (1 - math.cos(a)) / 2                    # 0 leading .. 1 trailing
            thick = th * (1.2 * math.sqrt(max(u, 0)) * (1 - u) + 0.04) * (1 if math.sin(a) >= 0 else -0.55)
            rg.append((x, y + thick, zle - u * ch))
        rings.append(rg)
    return loft(part, rings, pick)

def fin(part, z0, z1, y0, y1, chord0, chord1, sweep, th, matname, x=0.0, n=10):
    """a vertical surface from y0 (root) to y1 (tip), leading edge from z0, swept back by sweep"""
    rings = []
    steps = 5
    for i in range(steps + 1):
        f = i / steps
        y = y0 + (y1 - y0) * f
        zle = z0 - sweep * f
        ch = chord0 + (chord1 - chord0) * f
        rg = []
        for k in range(n):
            a = 2 * math.pi * k / n
            u = (1 - math.cos(a)) / 2
            t = th * (1.2 * math.sqrt(max(u, 0)) * (1 - u) + 0.05) * (1 if math.sin(a) >= 0 else -1)
            rg.append((x + t, y, zle - u * ch))
        rings.append(rg)
    return loft(part, rings, lambda gc, nn: matname)

# ------------------------------------------------------------------ scene, ambient occlusion, levels of detail, export
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 96
    sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); sc.world = w
    w.light_settings.distance = 0.9
    return sc

def finish(ob, subdiv=0, weld=0.0004):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    if weld:
        bm = bmesh.new(); bm.from_mesh(ob.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
        bm.to_mesh(ob.data); bm.free()
    if subdiv:
        m = ob.modifiers.new('sub', 'SUBSURF'); m.levels = subdiv; m.render_levels = subdiv
        bpy.ops.object.modifier_apply(modifier='sub')
    # crisp where faces meet at a sharp angle, smooth elsewhere
    me = ob.data
    try:
        bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
    except Exception:
        try:
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
        except Exception:
            pass
    return ob

def bake_ao(objs, ground=None):
    sc = bpy.context.scene
    extra = []
    if ground is not None:
        me = bpy.data.meshes.new('ground')
        s = 40
        me.from_pydata([g(-s, ground, -s), g(s, ground, -s), g(s, ground, s), g(-s, ground, s)], [], [(0, 1, 2, 3)])
        gob = bpy.data.objects.new('ground', me); sc.collection.objects.link(gob); extra.append(gob)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for ob in objs:
        ca = ob.data.color_attributes.new('ao', 'BYTE_COLOR', 'CORNER')
        ob.data.color_attributes.active_color = ca
        ob.data.color_attributes.render_color_index = ob.data.color_attributes.active_color_index
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    sc.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.bake(type='AO')
    # lamps and glass are not darkened
    for ob in objs:
        me = ob.data
        lit = [i for i, m in enumerate(me.materials) if m.name.startswith(('GLOW', 'SIREN', 'LAMP', 'GLASS'))]
        if lit:
            col = me.color_attributes['ao']
            for p in me.polygons:
                if p.material_index in lit:
                    for li in p.loop_indices:
                        col.data[li].color = (1, 1, 1, 1)
    for o in extra:
        bpy.data.objects.remove(o)

def lod_copy(ob, ratio, tag):
    c = ob.copy(); c.data = ob.data.copy(); c.name = ob.name.replace('LOD0_', tag + '_')
    bpy.context.scene.collection.objects.link(c)
    if ratio < 1:
        m = c.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
        for o in bpy.context.selected_objects:
            o.select_set(False)
        c.select_set(True); bpy.context.view_layer.objects.active = c
        bpy.ops.object.modifier_apply(modifier='dec')
    return c

def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)

def set_origin(ob, hub):
    """move the object's origin to the hub (game coords) so it turns about it"""
    h = g(*hub)
    ob.data.transform(Matrix.Translation(-h))
    ob.location = h

def export(name, objs):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    path = os.path.join(OUT, name + '.glb')
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
              export_normals=True, export_texcoords=False, export_materials='EXPORT', export_animations=False, export_extras=False)
    try:
        bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw, export_colors=True)
    print(name, os.path.getsize(path), 'bytes', ', '.join('%s %d' % (o.name, tris(o)) for o in objs), flush=True)

def levels(parts, ratios=(1.0, 0.3, 0.07), ground=None, hubs=None):
    """parts: {name: object at LOD0}. Bake, then make LOD1 and LOD2 by decimation."""
    hubs = hubs or {}
    objs = []
    for n, ob in parts.items():
        ob.name = 'LOD0_' + n
    bake_ao(list(parts.values()), ground)
    for n, ob in parts.items():
        objs.append(ob)
        for tag, r in (('LOD1', ratios[1]), ('LOD2', ratios[2])):
            objs.append(lod_copy(ob, r if n == 'body' else max(r, 0.25), tag))
    for o in objs:
        for n, hub in hubs.items():
            if o.name.endswith('_' + n):
                set_origin(o, hub)
    return objs

# ------------------------------------------------------------------ the police helicopter
def heli():
    reset()
    B = Part('body')
    # fuselage: sections from the nose to the end of the boom (z, centre y, width, height, roundness)
    S = [(2.62, -0.06, 0.16, 0.2, 2.0), (2.5, -0.04, 0.72, 0.8, 2.2), (2.3, 0.0, 1.22, 1.32, 2.4), (2.0, 0.05, 1.55, 1.7, 2.6),
         (1.5, 0.1, 1.74, 1.9, 2.9), (0.8, 0.12, 1.8, 1.96, 3.1), (0.0, 0.12, 1.8, 1.96, 3.1), (-0.7, 0.18, 1.62, 1.82, 3.0),
         (-1.3, 0.32, 1.12, 1.3, 2.6), (-1.8, 0.46, 0.62, 0.74, 2.2), (-2.4, 0.55, 0.42, 0.5, 2.0), (-4.2, 0.62, 0.28, 0.34, 2.0),
         (-5.35, 0.66, 0.2, 0.26, 2.0), (-5.6, 0.67, 0.1, 0.14, 2.0)]
    N = 40
    rings = [ring(0, cy, z, w, h, e, N) for z, cy, w, h, e in refine(S, 2)]

    def pick(c, n):
        x, y, z = c
        a = ANGLE[0]
        up = a if a <= 90 else 180 - a if a <= 180 else a - 360    # -90 (belly) .. 90 (top), either side
        # windscreen, chin windows, the windows of the front and rear doors
        if z > 1.62 and up > -12:
            return 'GLASS'
        if z > 1.95 and -40 < up <= -12 and 200 < a < 340 and not 262 < a < 278:
            return 'GLASS'
        if 1.0 < z < 1.55 and -6 < up < 48:
            return 'GLASS'
        if -0.62 < z < 0.88 and 10 < up < 46:
            return 'GLASS'
        if up < -58 and z > -1.0:
            return 'TRIM'                              # the belly
        if -34 < up < -16 and z > -2.2:
            return 'WHITE'                             # the band along the side
        return 'PAINT'
    loft(B, rings, pick)
    # door frames: thin raised strips round the door windows
    for s in (1, -1):
        for z in (-0.68, 0.96):
            box(B, s * 0.86, 0.22, z, 0.04, 1.3, 0.05, 'TRIM')
        box(B, s * 0.86, 0.9, 0.14, 0.04, 0.05, 1.6, 'TRIM')
        box(B, s * 0.84, -0.48, 0.14, 0.04, 0.05, 1.6, 'TRIM')
        box(B, s * 0.88, 0.05, 0.62, 0.05, 0.05, 0.18, 'CHROME')             # handle
    # engine cowling and its intake, exhausts
    cow = [ring(0, cy, z, w, h, e, 20) for z, cy, w, h, e in [(0.95, 1.02, 0.5, 0.2, 2.2), (0.7, 1.12, 1.0, 0.42, 2.6), (-0.6, 1.16, 1.06, 0.5, 2.8), (-1.5, 0.95, 0.7, 0.36, 2.4), (-1.9, 0.82, 0.3, 0.16, 2.0)]]
    loft(B, cow, lambda c, n: 'PAINT')
    for s in (1, -1):
        box(B, s * 0.42, 1.16, 0.55, 0.12, 0.2, 0.3, 'TRIM')                 # intake
        tube(B, [(s * 0.3, 1.25, -1.2), (s * 0.34, 1.3, -1.55), (s * 0.4, 1.28, -1.75)], 0.09, 'METAL', seg=10)
    cylinder(B, (0, 1.42, 0.2), 'y', 0.13, 0.36, 'METAL', seg=14)           # mast
    # tail: fin, stabiliser with end plates, the tail rotor's gearbox
    fin(B, -4.75, -5.6, 0.66, 1.85, 0.75, 0.42, 0.45, 0.12, 'PAINT')
    fin(B, -4.95, -5.55, 0.62, 0.05, 0.45, 0.3, 0.12, 0.08, 'PAINT')
    wing(B, 0.0, 0.85, 0.66, 0.66, -4.25, -4.35, 0.5, 0.4, 0.07, 0.05, lambda c, n: 'PAINT')
    wing(B, 0.0, -0.85, 0.66, 0.66, -4.25, -4.35, 0.5, 0.4, 0.07, 0.05, lambda c, n: 'PAINT')
    for s in (1, -1):
        fin(B, -4.3, -4.6, 0.45, 0.95, 0.42, 0.32, 0.1, 0.05, 'PAINT', x=s * 0.86)
    cylinder(B, (0.12, 1.02, -5.35), 'x', 0.11, 0.24, 'METAL', seg=12)
    # skids: two runners curling up at the front, two cross tubes
    for s in (1, -1):
        path = [(s * 0.98, -1.3, -1.45), (s * 0.98, -1.3, 0.2), (s * 0.98, -1.3, 1.55), (s * 0.98, -1.25, 1.85), (s * 0.98, -1.1, 2.02), (s * 0.98, -0.95, 2.05)]
        tube(B, path, 0.045, 'TRIM', seg=10)
        for z in (1.05, -0.55):
            tube(B, [(s * 0.98, -1.3, z), (s * 0.95, -1.12, z), (s * 0.82, -0.96, z), (s * 0.6, -0.86, z)], 0.05, 'TRIM', seg=10)
        box(B, s * 0.98, -1.22, 0.25, 0.14, 0.03, 0.34, 'METAL')              # step
    # searchlight under the nose: a yoke and a lamp housing with its lens
    cylinder(B, (-0.42, -0.88, 1.75), 'y', 0.05, 0.16, 'TRIM', seg=10)
    cylinder(B, (-0.42, -1.04, 1.8), 'z', 0.16, 0.34, 'PLASTIC', seg=18, capmat='LAMP_HEAD')
    # camera turret on the other side
    bm = B.bm
    sph = bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=0.17)
    bmesh.ops.translate(bm, vec=g(0.45, -1.0, 1.85), verts=sph['verts'])
    for f in {f for v in sph['verts'] for f in v.link_faces}:
        f.material_index = B.mat('PLASTIC')
    box(B, 0.45, -1.0, 2.0, 0.12, 0.09, 0.04, 'GLASS')
    # lamps: navigation (red on the left, green on the right), white at the tail, beacons, police blue
    box(B, 0.9, 0.95, -4.32, 0.06, 0.06, 0.1, 'GLOW_R')
    box(B, -0.9, 0.95, -4.32, 0.06, 0.06, 0.1, 'GLOW_G')
    box(B, 0, 1.0, -5.63, 0.05, 0.06, 0.05, 'GLOW_W')
    cylinder(B, (0, 1.42, -0.95), 'y', 0.07, 0.08, 'SIREN_R', seg=10)
    cylinder(B, (0, -0.92, -0.35), 'y', 0.07, 0.08, 'SIREN_R', seg=10)
    for s in (1, -1):
        box(B, s * 0.9, -0.2, 1.3, 0.05, 0.07, 0.16, 'SIREN_B')
    box(B, 0, 1.78, -5.2, 0.04, 0.05, 0.12, 'SIREN_B')
    # aerials
    box(B, 0, -1.05, 0.5, 0.02, 0.3, 0.12, 'TRIM', rot=(0.3, 0, 0))
    box(B, 0, 1.2, -1.7, 0.02, 0.25, 0.1, 'TRIM', rot=(-0.4, 0, 0))
    # inside: floor, two front seats, a bench, the instrument panel
    box(B, 0, -0.7, 0.6, 1.4, 0.04, 2.6, 'CLOTH')
    for s in (1, -1):
        box(B, s * 0.42, -0.45, 1.05, 0.48, 0.12, 0.5, 'CLOTH')
        box(B, s * 0.42, -0.05, 0.78, 0.48, 0.72, 0.12, 'CLOTH', rot=(-0.12, 0, 0))
    box(B, 0, -0.45, -0.3, 1.4, 0.14, 0.5, 'CLOTH')
    box(B, 0, -0.05, -0.55, 1.4, 0.7, 0.12, 'CLOTH')
    box(B, 0, -0.18, 1.85, 1.2, 0.32, 0.3, 'PLASTIC', rot=(0.5, 0, 0))
    body = finish(B.obj(), subdiv=0)

    R = Part('rotor')
    cylinder(R, (0, 1.64, 0.2), 'y', 0.24, 0.16, 'METAL', seg=16)
    for k in range(4):
        a = k * math.pi / 2
        ca, sa = math.cos(a), math.sin(a)
        # a blade: thin, a little narrower at the tip, with a slight twist
        rings = []
        for i in range(6):
            f = i / 5
            r = 0.25 + 4.55 * f
            ch = 0.32 - 0.06 * f
            t = 0.035 - 0.015 * f
            tw = 0.12 * (1 - f)
            rg = []
            for kk in range(8):
                b = 2 * math.pi * kk / 8
                u, v = (math.cos(b) * 0.5) * ch, math.sin(b) * t
                u, v = u * math.cos(tw) - v * math.sin(tw), u * math.sin(tw) + v * math.cos(tw)
                # along the blade (r), across it (u), up (v)
                rg.append((ca * r - sa * u, 1.66 + v + 0.002 * r, 0.2 + sa * r + ca * u))
            rings.append(rg)
        loft(R, rings, lambda c, n: 'TRIM')
        box(R, ca * 4.78, 1.665, 0.2 + sa * 4.78, 0.06 if abs(sa) > 0.5 else 0.08, 0.04, 0.08 if abs(sa) > 0.5 else 0.06, 'WHITE')
    rotor = finish(R.obj())

    T = Part('tailrotor')
    cylinder(T, (0.27, 1.02, -5.35), 'x', 0.09, 0.08, 'METAL', seg=12)
    for k in range(2):
        a = k * math.pi
        rings = []
        for i in range(4):
            f = i / 3
            r = 0.08 + 0.82 * f
            rg = []
            for kk in range(6):
                b = 2 * math.pi * kk / 6
                u, v = math.cos(b) * 0.07, math.sin(b) * 0.012
                rg.append((0.29 + v, 1.02 + math.cos(a) * r - math.sin(a) * u, -5.35 + math.sin(a) * r + math.cos(a) * u))
            rings.append(rg)
        loft(T, rings, lambda c, n: 'TRIM')
    trot = finish(T.obj())
    objs = levels({'body': body, 'rotor': rotor, 'tailrotor': trot}, ratios=(1, 0.28, 0.06),
                  hubs={'rotor': (0, 1.64, 0.2), 'tailrotor': (0.27, 1.02, -5.35)})
    export('heli', objs)

# ------------------------------------------------------------------ the light aircraft (high wing, four seats)
def lightplane():
    reset()
    B = Part('body')
    S = [(4.25, 1.45, 0.3, 0.3, 2.0), (4.05, 1.45, 0.86, 0.82, 2.4), (3.4, 1.5, 1.08, 1.0, 2.8), (2.75, 1.6, 1.12, 1.18, 3.0),
         (2.2, 1.7, 1.16, 1.36, 3.2), (1.0, 1.7, 1.18, 1.38, 3.4), (0.0, 1.72, 1.1, 1.3, 3.2), (-1.0, 1.8, 0.8, 0.98, 2.8),
         (-2.4, 1.9, 0.5, 0.66, 2.4), (-3.8, 1.98, 0.28, 0.44, 2.2), (-4.45, 2.0, 0.14, 0.3, 2.0)]
    rings = [ring(0, cy, z, w, h, e, 56) for z, cy, w, h, e in refine(S, 4)]

    def pick(c, n):
        x, y, z = c
        a = ANGLE[0]
        side = min(abs(a - 0), abs(a - 360), abs(a - 180))         # degrees above (+) the side line, either side
        up = a if a <= 90 else 180 - a if a <= 180 else -1
        if 2.25 < z < 2.95 and 52 < up <= 90:
            return 'GLASS'                                         # windscreen
        if -0.35 < z < 2.15 and 14 < up < 44:
            return 'GLASS'                                         # side windows
        if -0.95 < z < -0.45 and 16 < up < 40:
            return 'GLASS'                                         # rear windows
        if 190 < a < 350 and (a < 214 or a > 326):
            return 'ACCENT'                                        # the stripe
        return 'PAINT'
    loft(B, rings, pick)
    for s in (1, -1):
        box(B, s * 0.59, 1.95, 1.0, 0.03, 0.62, 0.04, 'TRIM')        # door frame
        box(B, s * 0.6, 1.62, 1.35, 0.04, 0.03, 0.12, 'CHROME')
        box(B, s * 0.47, 1.33, 3.85, 0.06, 0.14, 0.25, 'TRIM')       # cowl louvre
        tube(B, [(s * 0.22, 1.05, 3.4), (s * 0.24, 0.98, 3.1)], 0.04, 'METAL', seg=8)   # exhaust
    # wing: tapered from the fuselage to the tips, with nav lights
    for s in (1, -1):
        wing(B, s * 0.55, s * 5.6, 2.42, 2.5, 1.7, 1.55, 1.55, 1.15, 0.16, 0.1,
             lambda c, n: 'ACCENT' if abs(c[0]) > 5.25 else 'PAINT')
        box(B, s * 5.62, 2.5, 1.45, 0.06, 0.07, 0.16, 'GLOW_R' if s > 0 else 'GLOW_G')
        # struts
        tube(B, [(s * 0.56, 1.25, 1.0), (s * 2.7, 2.38, 0.95)], [0.05, 0.04], 'PAINT', seg=8)
    box(B, 0, 2.47, 1.0, 1.15, 0.12, 1.5, 'PAINT')                  # wing centre over the cabin
    # tail
    for s in (1, -1):
        wing(B, s * 0.12, s * 1.85, 1.98, 2.0, -3.4, -3.6, 0.95, 0.65, 0.09, 0.06, lambda c, n: 'PAINT')
    fin(B, -3.0, -4.05, 2.05, 3.25, 1.35, 0.7, 0.55, 0.12, 'PAINT')
    box(B, 0, 3.27, -4.0, 0.08, 0.06, 0.55, 'ACCENT')
    box(B, 0, 3.0, -4.55, 0.05, 0.06, 0.06, 'GLOW_W')
    box(B, 0, 3.3, -3.75, 0.06, 0.06, 0.1, 'SIREN_R')                # beacon
    # landing gear: spring legs, wheels with spats, the nose leg
    for s in (1, -1):
        tube(B, [(s * 0.5, 1.12, 0.65), (s * 1.3, 0.32, 0.6)], 0.045, 'METAL', seg=8)
        cylinder(B, (s * 1.36, 0.3, 0.6), 'x', 0.3, 0.17, 'RUBBER', seg=18)
        cylinder(B, (s * 1.45, 0.3, 0.6), 'x', 0.13, 0.03, 'METAL', seg=12)
        spat = [ring(s * 1.36, cy, z, 0.28, h, 2.4, 14) for z, cy, h in [(1.1, 0.42, 0.12), (0.85, 0.36, 0.5), (0.4, 0.38, 0.56), (0.1, 0.44, 0.26), (-0.05, 0.47, 0.1)]]
        loft(B, spat, lambda c, n: 'PAINT')
    tube(B, [(0, 1.0, 3.5), (0, 0.27, 3.42)], 0.045, 'METAL', seg=8)
    cylinder(B, (0, 0.26, 3.42), 'x', 0.25, 0.14, 'RUBBER', seg=16)
    # inside: seats and the panel
    for s in (1, -1):
        box(B, s * 0.27, 1.38, 1.5, 0.42, 0.12, 0.45, 'CLOTH')
        box(B, s * 0.27, 1.75, 1.25, 0.42, 0.65, 0.1, 'CLOTH', rot=(-0.15, 0, 0))
    box(B, 0, 1.38, 0.5, 0.95, 0.12, 0.45, 'CLOTH')
    box(B, 0, 1.75, 0.25, 0.95, 0.6, 0.1, 'CLOTH')
    box(B, 0, 1.85, 2.25, 1.0, 0.3, 0.12, 'PLASTIC')
    # spinner
    sp = [ring(0, 1.45, z, w, w, 2.0, 16) for z, w in [(4.22, 0.4), (4.4, 0.34), (4.55, 0.2), (4.62, 0.04)]]
    loft(B, sp, lambda c, n: 'WHITE')
    body = finish(B.obj())

    Pp = Part('prop')
    for k in range(2):
        a = k * math.pi
        rings = []
        for i in range(6):
            f = i / 5
            r = 0.1 + 0.85 * f
            ch = 0.13 - 0.03 * f + 0.03 * math.sin(f * math.pi)
            tw = 0.6 - 0.45 * f
            rg = []
            for kk in range(8):
                b = 2 * math.pi * kk / 8
                u, v = math.cos(b) * ch * 0.5, math.sin(b) * 0.018
                u, v = u * math.cos(tw) - v * math.sin(tw), u * math.sin(tw) + v * math.cos(tw)
                rg.append((math.cos(a) * r - math.sin(a) * u, 1.45 + math.sin(a) * r + math.cos(a) * u, 4.38 + v))
            rings.append(rg)
        loft(Pp, rings, lambda c, n: 'TRIM' if math.hypot(c[0], c[1] - 1.45) < 0.85 else 'GLOW_W' if False else 'WHITE')
    prop = finish(Pp.obj())
    objs = levels({'body': body, 'prop': prop}, ratios=(1, 0.3, 0.07), ground=0.0, hubs={'prop': (0, 1.45, 4.38)})
    export('lightplane', objs)

# ------------------------------------------------------------------ the centre-console boat
def boat():
    reset()
    B = Part('body')
    L, W = 8.6, 2.9
    rings = []
    N = 18
    for i in range(N + 1):
        t = i / N
        z = -L / 2 + t * L
        w = (W / 2) * (1 if t < 0.55 else math.cos((t - 0.55) / 0.45 * math.pi / 2) ** 0.75)
        w = max(w, 0.03)
        keel = -0.56 + 0.22 * t + 0.35 * max(0, t - 0.75) ** 2 * 8
        deck = 0.9 + 0.38 * t * t
        chine = keel * 0.32 + 0.12 * t
        half = [(0, keel), (w * 0.45, keel * 0.65 + 0.05 * t), (w * 0.86, chine), (w * 0.9, chine + 0.04), (w * 1.0, 0.25), (w * 1.02, deck * 0.7), (w * 1.0, deck)]
        # the stem rakes forward: the higher a point, the further forward at the bow
        rk = lambda y: z + 0.5 * t ** 4 * max(0.0, min(1.0, (y - keel) / 1.6))
        pts = [(x, y, rk(y)) for x, y in half] + [(-x, y, rk(y)) for x, y in reversed(half[1:])]
        rings.append(pts)
    # (the last ring is the bow point: shrink it)
    def pick(c, n):
        x, y, z = c
        if y < 0.05:
            return 'BOTTOM'
        if 0.05 <= y < 0.17:
            return 'NAVY'                                          # boot stripe
        return 'PAINT'
    loft(B, rings, pick, cap0=True, cap1=False)
    # deck: the cockpit floor and the gunwale caps (inner walls a little inside the hull)
    inner = []
    for i in range(1, N + 1):
        t = i / N
        z = -L / 2 + t * L
        w = (W / 2 - 0.12) * (1 if t < 0.55 else math.cos((t - 0.55) / 0.45 * math.pi / 2) ** 0.75)
        deck = 0.9 + 0.38 * t * t
        keel = -0.56 + 0.22 * t + 0.35 * max(0, t - 0.75) ** 2 * 8
        inner.append((max(w, 0.02), deck, z + 0.5 * t ** 4 * max(0.0, min(1.0, (deck - keel) / 1.6)) - 0.05 * t))
    bm = B.bm
    fl = B.mat('DECK'); cap = B.mat('WHITE')
    for a, b in zip(inner[:-1], inner[1:]):
        # floor (0.55 above the waterline aft, rising forward), inner wall, cap
        fa, fb = 0.5 + 0.3 * ((a[2] + L / 2) / L) ** 2, 0.5 + 0.3 * ((b[2] + L / 2) / L) ** 2
        for s in (1, -1):
            q = [bm.verts.new(g(s * a[0], fa, a[2])), bm.verts.new(g(0, fa, a[2])), bm.verts.new(g(0, fb, b[2])), bm.verts.new(g(s * b[0], fb, b[2]))]
            f = bm.faces.new(q if s < 0 else list(reversed(q))); f.material_index = fl
            q = [bm.verts.new(g(s * a[0], fa, a[2])), bm.verts.new(g(s * b[0], fb, b[2])), bm.verts.new(g(s * b[0], b[1] - 0.02, b[2])), bm.verts.new(g(s * a[0], a[1] - 0.02, a[2]))]
            f = bm.faces.new(q if s > 0 else list(reversed(q))); f.material_index = cap
            wa, wb = a[0] + 0.14, b[0] + 0.14
            q = [bm.verts.new(g(s * a[0], a[1] - 0.02, a[2])), bm.verts.new(g(s * b[0], b[1] - 0.02, b[2])), bm.verts.new(g(s * wb, b[1] + 0.01, b[2])), bm.verts.new(g(s * wa, a[1] + 0.01, a[2]))]
            f = bm.faces.new(q if s > 0 else list(reversed(q))); f.material_index = cap
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    # transom: engine bracket and two outboard motors
    box(B, 0, 0.75, -4.38, 2.3, 0.5, 0.16, 'WHITE')
    for s in (1, -1):
        cw = [ring(s * 0.55, y, -4.85, w, d, 2.6, 16) for y, w, d in []]
        motor = [ring(s * 0.55, 0, 0, 0.5, 0.75, 2.6, 16)]
        # cowling: rounded block, leg and skeg below
        cowl = []
        for y, w, d in [(1.85, 0.2, 0.3), (1.78, 0.46, 0.72), (1.45, 0.52, 0.8), (1.05, 0.46, 0.66), (0.92, 0.3, 0.42)]:
            cowl.append([(s * 0.55 + p[0], y, -4.85 + p[1]) for p in [(0.5 * w * math.cos(2 * math.pi * k / 16), 0.5 * d * math.sin(2 * math.pi * k / 16)) for k in range(16)]])
        loft(B, cowl, lambda c, n: 'TRIM' if c[1] > 1.2 else 'PLASTIC')
        box(B, s * 0.55, 0.35, -4.9, 0.13, 1.1, 0.28, 'PLASTIC')
        cylinder(B, (s * 0.55, -0.22, -4.82), 'z', 0.1, 0.42, 'PLASTIC', seg=12)
        box(B, s * 0.55, 1.42, -4.47, 0.4, 0.04, 0.02, 'WHITE')
    # console with its screen, the T-top on four posts, the leaning post, seats
    box(B, 0, 1.05, 0.55, 1.15, 1.0, 1.05, 'WHITE')
    box(B, 0, 1.62, 0.92, 1.05, 0.2, 0.35, 'TRIM', rot=(0.35, 0, 0))
    box(B, 0, 1.85, 1.1, 1.12, 0.42, 0.04, 'GLASS', rot=(-0.45, 0, 0))
    for x, z in ((0.62, 1.2), (-0.62, 1.2), (0.62, -0.6), (-0.62, -0.6)):
        tube(B, [(x, 0.6, z), (x, 2.0, z), (x * 0.95, 2.6, z * 0.95)], 0.035, 'CHROME', seg=8)
    box(B, 0, 2.66, 0.3, 1.7, 0.08, 2.2, 'NAVY')
    box(B, 0, 2.72, -0.6, 0.06, 0.06, 0.06, 'GLOW_W')
    box(B, 0, 0.95, -0.55, 0.9, 0.45, 0.45, 'WHITE')
    box(B, 0, 1.27, -0.55, 0.92, 0.1, 0.5, 'CUSHION')
    box(B, 0, 1.55, -0.78, 0.92, 0.5, 0.1, 'CUSHION')
    box(B, 0, 0.98, -3.6, 2.2, 0.36, 0.55, 'WHITE')
    box(B, 0, 1.2, -3.6, 2.2, 0.08, 0.55, 'CUSHION')
    box(B, 0, 1.15, 2.6, 1.6, 0.22, 1.2, 'CUSHION')
    # bow rail, cleats, nav lights
    for s in (1, -1):
        path = []
        for i in range(8):
            t = 0.55 + 0.42 * i / 7
            z = -L / 2 + t * L
            w = (W / 2 - 0.08) * math.cos((t - 0.55) / 0.45 * math.pi / 2) ** 0.75
            path.append((s * max(w, 0.05), 0.9 + 0.38 * t * t + 0.32, z))
        tube(B, path, 0.025, 'CHROME', seg=6)
        for p in path[::3]:
            tube(B, [(p[0], p[1] - 0.32, p[2]), p], 0.02, 'CHROME', seg=6, caps=False)
        box(B, s * 0.95, 1.3, 3.0, 0.06, 0.05, 0.1, 'GLOW_R' if s > 0 else 'GLOW_G')
        box(B, s * 1.25, 0.97, -3.9, 0.08, 0.04, 0.22, 'CHROME')
    body = finish(B.obj())
    objs = levels({'body': body}, ratios=(1, 0.3, 0.08))
    export('boat', objs)

# ------------------------------------------------------------------ the boats of round 10: shared pieces
# (the Keys and the harbour: pontoon, sportfish, sailboat, jetski, skiff, cruiser)
def quad(P, pts, matname, want=None):
    """one face through game points; turned to face `want` (a game direction) when given"""
    bm = P.bm
    f = bm.faces.new([bm.verts.new(g(*p)) for p in pts])
    f.normal_update()
    if want is not None and f.normal.dot(g(*want)) < 0:
        f.normal_flip()
    f.material_index = P.mat(matname)
    return f

def cut(half, levels):
    """extra points on a section's polyline at the given heights (so that the boot stripe and
    the bands follow the edges of the faces instead of stepping across them)"""
    k, s = half[0][1], half[-1][1]
    for y in sorted(levels):
        y = min(max(y, k + 0.01), s - 0.01)
        for i in range(len(half) - 1):
            (xa, ya), (xb, yb) = half[i], half[i + 1]
            if ya <= y < yb:
                f = (y - ya) / (yb - ya)
                half.insert(i + 1, (lerp(xa, xb, f), y))
                break
        else:
            half.insert(len(half) - 1, (lerp(half[-2][0], half[-1][0], 0.5), (half[-2][1] + half[-1][1]) / 2))
    return half

def hull(P, L, z0, ts, hw, keel, sheer, pick, chine=None, rake=0.5, flare=0.03, transom='PAINT', cuts=None):
    """an open hull (no lid) lofted from the transom at z0 to the bow at z0 + L. hw(t), keel(t),
    sheer(t) for t from 0 (transom) to 1 (bow); chine(t) the chine's height for a hard-chined
    hull, None for round bilges. pick(centre, t) -> material. Faces point out of the hull."""
    rings = []
    for t in ts:
        z = z0 + t * L
        w = max(hw(t), 0.03)
        k, s = keel(t), sheer(t)
        if chine:
            c = chine(t)
            half = [(0, k), (w * 0.5, k + (c - k) * 0.55), (w * 0.86, c), (w * 0.9, c + 0.035), (w * 0.985, c + (s - c) * 0.42), (w * (1 + flare), c + (s - c) * 0.8), (w, s)]
        else:
            half = [(0, k)]
            for j in range(1, 8):
                a = j / 7 * math.pi / 2
                half.append((w * (1 + flare * math.sin(a * 2)) * math.sin(a) ** 0.5, k + (s - k) * (1 - math.cos(a) ** 1.4)))
            half[-1] = (w, s)
        if cuts:
            half = cut(half, cuts(t))
        # the stem rakes forward: the higher a point, the further forward at the bow
        rk = lambda y: z + rake * t ** 3 * max(0.0, min(1.0, (y - k) / max(0.3, s - k)))
        sec = [(-x, y, rk(y)) for x, y in reversed(half)] + [(x, y, rk(y)) for x, y in half[1:]]
        rings.append((sec, (k + s) / 2, t))
    for (a, ma, t), (b, mb, _) in zip(rings[:-1], rings[1:]):
        for k in range(len(a) - 1):
            pts = [a[k], a[k + 1], b[k + 1], b[k]]
            cx = sum(p[0] for p in pts) / 4; cy = sum(p[1] for p in pts) / 4; cz = sum(p[2] for p in pts) / 4
            quad(P, pts, pick((cx, cy, cz), t), want=(cx, cy - ma, 0))
    sec0 = rings[0][0]
    quad(P, sec0, transom, want=(0, 0, -1))
    return rings

def deck(P, zs, hw, floor, top, capw=0.12, floormat='DECK', wallmat='WHITE', capmat='WHITE'):
    """the deck inside the hull: floor(z), the inner walls up to top(z), the caps on the
    gunwales (capw wide, outwards); hw(z) the inside half width"""
    cw = capw if callable(capw) else (lambda z: capw)
    for za, zb in zip(zs[:-1], zs[1:]):
        wa, wb = max(hw(za), 0.02), max(hw(zb), 0.02)
        fa, fb = floor(za), floor(zb)
        ta, tb = top(za), top(zb)
        quad(P, [(wa, fa, za), (-wa, fa, za), (-wb, fb, zb), (wb, fb, zb)], floormat(za) if callable(floormat) else floormat, (0, 1, 0))
        for s in (1, -1):
            if ta - fa > 0.01 or tb - fb > 0.01:
                quad(P, [(s * wa, fa, za), (s * wb, fb, zb), (s * wb, tb, zb), (s * wa, ta, za)], wallmat, (-s, 0, 0))
            quad(P, [(s * wa, ta, za), (s * wb, tb, zb), (s * (wb + cw(zb)), tb + 0.01, zb), (s * (wa + cw(za)), ta + 0.01, za)], capmat, (0, 1, 0))

def rail(P, path, r=0.022, posts=(), drop=0.4, mat='CHROME', seg=6):
    tube(P, path, r, mat, seg=seg)
    for i in posts:
        p = path[i]
        tube(P, [(p[0], p[1] - drop, p[2]), p], r * 0.85, mat, seg=seg, caps=False)

def wheel(P, c, r, tilt=0.5, mat='TRIM'):
    """a steering wheel facing aft, its top leaning back by `tilt`"""
    v = (0, math.cos(tilt), -math.sin(tilt))
    pts = [(c[0] + math.cos(a) * r, c[1] + math.sin(a) * r * v[1], c[2] + math.sin(a) * r * v[2]) for a in [2 * math.pi * k / 16 for k in range(17)]]
    tube(P, pts, r * 0.09, mat, seg=6, caps=False)
    for a in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6):
        tube(P, [c, (c[0] + math.cos(a) * r, c[1] + math.sin(a) * r * v[1], c[2] + math.sin(a) * r * v[2])], r * 0.06, 'CHROME', seg=4, caps=False)
    tube(P, [(c[0], c[1] + 0.04 * math.sin(tilt), c[2] + 0.04 * math.cos(tilt)), (c[0], c[1] - 0.12 * math.sin(tilt), c[2] + 0.18 * math.cos(tilt))], r * 0.18, 'CHROME', seg=8)

def outboard(P, x, z, yb, s=1.0, cowl='TRIM'):
    """an outboard motor hung on a transom whose top is at yb, its leg reaching under the water"""
    rings = []
    for y, w, d in [(0.93, 0.2, 0.3), (0.86, 0.46, 0.72), (0.53, 0.52, 0.8), (0.13, 0.46, 0.66), (0.0, 0.3, 0.42)]:
        rings.append([(x + 0.5 * w * s * math.cos(2 * math.pi * k / 16), yb + y * s, z + 0.5 * d * s * math.sin(2 * math.pi * k / 16)) for k in range(16)])
    loft(P, rings, lambda c, n: cowl if c[1] > yb + 0.3 * s else 'PLASTIC')
    box(P, x, yb + 0.6 * s, z - 0.36 * s, 0.4 * s, 0.04, 0.02, 'WHITE')                 # the stripe on the cowl
    top, bot = yb, -0.28 * s
    box(P, x, (top + bot) / 2, z - 0.05 * s, 0.13 * s, top - bot, 0.28 * s, 'PLASTIC')    # the leg
    box(P, x, -0.05 * s, z - 0.02 * s, 0.34 * s, 0.025, 0.46 * s, 'PLASTIC')             # the plate over the propeller
    cylinder(P, (x, -0.24 * s, z + 0.02 * s), 'z', 0.085 * s, 0.42 * s, 'PLASTIC', seg=10, r2=0.06 * s)
    for k in range(3):                                                                    # the propeller
        a = k * 2 * math.pi / 3
        box(P, x + math.cos(a) * 0.12 * s, -0.24 * s + math.sin(a) * 0.12 * s, z - 0.22 * s, 0.07 * s, 0.17 * s, 0.02, 'METAL', rot=(0, 0.4, a))
    box(P, x, yb - 0.05, z + 0.28 * s, 0.2 * s, 0.2 * s, 0.12 * s, 'METAL')               # the clamp bracket

def ladder(P, a, b, half, rungs, mat='CHROME', r=0.022):
    for s in (1, -1):
        tube(P, [(a[0] + s * half, a[1], a[2]), (b[0] + s * half, b[1], b[2])], r, mat, seg=6)
    for i in range(1, rungs + 1):
        f = i / (rungs + 1)
        p = [a[m] + (b[m] - a[m]) * f for m in range(3)]
        tube(P, [(p[0] - half, p[1], p[2]), (p[0] + half, p[1], p[2])], r * 0.8, mat, seg=6, caps=False)

def lerp(a, b, f):
    return a + (b - a) * f

def stripes(lo=0.05, hi=0.17, accent=None):
    """bottom paint below the waterline, a boot stripe, the paint above (and a band under the sheer)"""
    def pick(c, t):
        y = c[1]
        if y < lo:
            return 'BOTTOM'
        if y < hi:
            return 'NAVY'
        if accent and accent[0](t) < y < accent[1](t):
            return accent[2]
        return 'PAINT'
    return pick

# ------------------------------------------------------------------ the pontoon party boat (7.3 m)
def pontoon():
    reset()
    B = Part('body')
    L, z0, X = 7.3, -3.55, 0.86
    # two aluminium tubes, their noses rising and tapering; a strake along each
    for s in (1, -1):
        rings = []
        for z, r, cy in [(-3.75, 0.18, 0.12), (-3.7, 0.3, 0.06), (-3.62, 0.32, 0.05), (2.4, 0.32, 0.05), (3.0, 0.3, 0.08), (3.45, 0.24, 0.15), (3.75, 0.15, 0.24), (3.9, 0.05, 0.3)]:
            rings.append([(s * X + r * math.cos(2 * math.pi * k / 20), cy + r * math.sin(2 * math.pi * k / 20), z) for k in range(20)])
        loft(B, rings, lambda c, n: 'ALU')
        box(B, s * (X + 0.3), 0.08, -0.6, 0.05, 0.04, 6.0, 'ALU')
        box(B, s * X, 0.4, -0.6, 0.12, 0.08, 6.6, 'ALU')                                   # the bracket under the deck
    for z in (-3.0, -2.0, -1.0, 0.0, 1.0, 2.0, 2.9):
        box(B, 0, 0.42, z, 2.0, 0.07, 0.1, 'ALU')                                          # cross members
    box(B, 0, 0.27, -3.15, 0.7, 0.42, 0.9, 'ALU')                                         # the motor pod between the tubes
    # the deck with a rubbing strake round it; its bow rounded
    box(B, 0, 0.52, -0.25, 2.56, 0.1, 6.6, 'DECK')
    rings = [ring(0, 0.52, z, w, 0.1, 2.4, 24) for z, w in [(3.05, 2.56), (3.35, 2.4), (3.55, 1.9), (3.62, 1.2)]]
    loft(B, rings, lambda c, n: 'DECK')
    for s in (1, -1):
        box(B, s * 1.3, 0.5, -0.25, 0.06, 0.1, 6.6, 'TRIM')
    box(B, 0, 0.5, -3.56, 2.6, 0.1, 0.06, 'TRIM')
    # the fence: panels in the paint between posts, a rail on top, a dark kick strip below
    def fence(a, b):
        n = max(1, int(round(math.dist(a, b) / 1.0)))
        tube(B, [(a[0], 1.42, a[1]), (b[0], 1.42, b[1])], 0.028, 'CHROME', seg=8)
        for i in range(n + 1):
            f = i / n
            p = (lerp(a[0], b[0], f), lerp(a[1], b[1], f))
            tube(B, [(p[0], 0.57, p[1]), (p[0], 1.42, p[1])], 0.022, 'CHROME', seg=6, caps=False)
        cx, cz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        ln = math.dist(a, b)
        yaw = math.atan2(b[0] - a[0], b[1] - a[1])
        box(B, cx, 1.02, cz, 0.035, 0.66, ln - 0.04, 'PAINT', rot=(0, yaw, 0))
        box(B, cx, 0.64, cz, 0.04, 0.12, ln - 0.04, 'TRIM', rot=(0, yaw, 0))
        box(B, cx, 1.31, cz, 0.04, 0.05, ln - 0.04, 'WHITE', rot=(0, yaw, 0))
    for s in (1, -1):
        fence((s * 1.24, -3.4), (s * 1.24, -2.5))          # (a gate at the stern on either side)
        fence((s * 1.24, -1.75), (s * 1.24, 2.6))
        fence((s * 1.24, 2.6), (s * 0.55, 3.35))           # round the bow, an opening in the middle
    fence((1.24, -3.4), (0.45, -3.4))                      # across the stern, the motor reached in the middle
    fence((-0.45, -3.4), (-1.24, -3.4))
    # the lounges: a U of couches at the bow, a bench across the stern facing forward, a helm seat
    def couch(cx, cz, w, d, back, yaw=0.0):
        box(B, cx, 0.78, cz, w, 0.42, d, 'WHITE', rot=(0, yaw, 0))
        box(B, cx, 1.03, cz, w + 0.02, 0.1, d + 0.02, 'CUSHION', rot=(0, yaw, 0))
        bx, bz = back
        box(B, bx, 1.28, bz, *( (0.12, 0.5, d) if abs(bx - cx) > 0.01 else (w, 0.5, 0.12) ), 'CUSHION', rot=(0, yaw, 0))
    for s in (1, -1):
        couch(s * 0.95, 1.1, 0.55, 2.4, (s * 1.18, 1.1))
        # (round the bow, along the angled fence: yaw of the fence, the seat 0.3 inside it)
        yaw = math.atan2(-s * 0.69, 0.75)
        nx, nz = -s * 0.75, -0.69
        l = math.hypot(nx, nz); nx, nz = nx / l, nz / l
        box(B, s * 0.895 + nx * 0.32, 0.78, 2.975 + nz * 0.32, 0.55, 0.42, 0.85, 'WHITE', rot=(0, yaw, 0))
        box(B, s * 0.895 + nx * 0.32, 1.03, 2.975 + nz * 0.32, 0.57, 0.1, 0.87, 'CUSHION', rot=(0, yaw, 0))
        box(B, s * 0.895 + nx * 0.06, 1.28, 2.975 + nz * 0.06, 0.12, 0.5, 0.85, 'CUSHION', rot=(0, yaw, 0))
    couch(0.25, -2.75, 1.5, 0.55, (0.25, -3.0))
    box(B, -0.95, 0.78, -2.75, 0.5, 0.42, 0.55, 'WHITE')                                  # a cooler beside the bench
    box(B, -0.95, 1.0, -2.75, 0.52, 0.03, 0.57, 'TRIM')
    # a table between the couches, on a post
    cylinder(B, (0, 0.85, 1.3), 'y', 0.05, 0.62, 'CHROME', seg=10)
    cylinder(B, (0, 1.17, 1.3), 'y', 0.42, 0.04, 'TEAK', seg=20)
    # the helm on the right: console, dark dash, screen, windscreen, wheel, throttle; the captain's chair
    hx, hz = -0.82, -0.9
    box(B, hx, 0.98, hz, 0.75, 0.82, 0.62, 'WHITE')
    box(B, hx, 1.42, hz + 0.1, 0.72, 0.1, 0.45, 'TRIM', rot=(0.35, 0, 0))
    box(B, hx, 1.5, hz + 0.08, 0.28, 0.16, 0.02, 'GLASS', rot=(-0.6, 0, 0))
    box(B, hx, 1.68, hz + 0.3, 0.74, 0.3, 0.025, 'GLASS', rot=(-0.4, 0, 0))
    wheel(B, (hx + 0.1, 1.5, hz - 0.12), 0.18, tilt=0.6)
    box(B, hx - 0.28, 1.47, hz - 0.08, 0.05, 0.14, 0.05, 'CHROME', rot=(0.4, 0, 0))
    cylinder(B, (hx, 0.75, hz - 0.85), 'y', 0.06, 0.38, 'CHROME', seg=10)
    box(B, hx, 0.98, hz - 0.85, 0.5, 0.12, 0.48, 'CUSHION')
    box(B, hx, 1.3, hz - 1.08, 0.5, 0.55, 0.1, 'CUSHION', rot=(-0.12, 0, 0))
    box(B, 0.82, 0.72, hz, 0.6, 0.32, 0.6, 'WHITE')                                       # a step box on the left
    # the bimini: four bows of tube from the fence up to a canvas over the middle of the deck
    xs = [1.2 * math.cos(math.pi * k / 10) for k in range(11)]
    for zb in (-1.8, -0.1):
        pts = [(1.2, 1.42, zb)] + [(x, 2.25 + 0.18 * (1 - (x / 1.2) ** 2), zb) for x in xs] + [(-1.2, 1.42, zb)]
        tube(B, pts, 0.02, 'CHROME', seg=6, caps=False)
    rows = []
    for x in xs:
        y = 2.27 + 0.18 * (1 - (x / 1.2) ** 2)
        rows.append([(x, y, -1.9), (x, y + 0.02, -1.0), (x, y, 0.0)] + [(x, y - 0.04, 0.0), (x, y - 0.02, -1.0), (x, y - 0.04, -1.9)])
    loft(B, rows, lambda c, n: 'CANVAS')
    for s in (1, -1):
        tube(B, [(s * 1.2, 2.2, 0.0), (s * 1.24, 1.42, 0.8)], 0.012, 'METAL', seg=4)       # straps
        tube(B, [(s * 1.2, 2.2, -1.9), (s * 1.24, 1.42, -2.6)], 0.012, 'METAL', seg=4)
    # the outboard on the pod, lamps, cleats
    outboard(B, 0, -4.0, 0.62, s=1.1)
    for s in (1, -1):
        box(B, s * 0.52, 0.65, 3.42, 0.06, 0.06, 0.1, 'GLOW_R' if s > 0 else 'GLOW_G')
        box(B, s * 1.2, 0.6, -3.3, 0.06, 0.05, 0.2, 'CHROME')
        box(B, s * 1.2, 0.6, 3.0, 0.06, 0.05, 0.2, 'CHROME')
    tube(B, [(-1.1, 1.42, -3.4), (-1.1, 2.2, -3.4)], 0.018, 'CHROME', seg=6)
    box(B, -1.1, 2.23, -3.4, 0.06, 0.06, 0.06, 'GLOW_W')
    body = finish(B.obj())
    export('pontoon', levels({'body': body}, ratios=(1, 0.3, 0.07)))

# ------------------------------------------------------------------ the sport-fishing yacht (12.3 m)
def sportfish():
    reset()
    B = Part('body')
    L, z0 = 12.3, -6.1
    hw = lambda t: 2.15 * (1 if t < 0.5 else math.cos((t - 0.5) / 0.5 * math.pi / 2) ** 0.7)
    keel = lambda t: -0.95 + 0.28 * t + 1.9 * max(0, t - 0.78) ** 2 * 6
    sheer = lambda t: 1.78 + 0.72 * t ** 2.2
    chine = lambda t: -0.25 + 0.3 * t + 0.6 * max(0, t - 0.7) ** 1.5
    ts = [i / 26 for i in range(27)]
    hull(B, L, z0, ts, hw, keel, sheer, stripes(0.05, 0.2, (lambda t: sheer(t) - 0.24, lambda t: sheer(t) - 0.12, 'WHITE')),
         chine=chine, rake=0.9, flare=0.06, cuts=lambda t: [0.05, 0.2, sheer(t) - 0.24, sheer(t) - 0.12])
    hwz = lambda z: hw((z - z0) / L)
    sz = lambda z: sheer((z - z0) / L)
    # cockpit low aft, the saloon and the foredeck higher, the bulwarks and their caps
    zs = [z0 + 0.02] + [lerp(z0, -2.3, i / 6) for i in range(1, 7)] + [-2.28] + [lerp(-2.28, z0 + L * 0.97, i / 14) for i in range(1, 15)]
    t_of = lambda z: (z - z0) / L
    floor = lambda z: 1.08 if z < -2.29 else 1.62 + 0.35 * max(0, t_of(z) - 0.4)
    deck(B, zs, lambda z: hwz(z) - 0.14 - 0.05 * max(0, t_of(z) - 0.8) * 10, floor,
         lambda z: max(floor(z) + 0.05, sz(z) - 0.02), capw=0.16, floormat=lambda z: 'TEAK' if z < -2.29 else 'DECK', wallmat='WHITE', capmat='WHITE')
    # the saloon: a house with a raked windscreen, a band of dark windows round it
    S = [(-2.36, 1.95, 3.5, 1.9, 7.0), (-2.3, 1.95, 3.6, 1.9, 7.0), (-1.0, 1.95, 3.64, 1.9, 7.0), (0.5, 1.95, 3.6, 1.9, 7.0),
         (1.3, 1.88, 3.45, 1.76, 6.0), (1.9, 1.75, 3.1, 1.5, 5.0), (2.4, 1.6, 2.5, 1.2, 4.0), (2.75, 1.5, 1.6, 0.96, 3.0)]
    rings = [ring(0, cy, z, w, h, e, 32) for z, cy, w, h, e in refine(S, 1)]
    def house(c, n):
        x, y, z = c
        a = ANGLE[0]
        side = a < 60 or a > 300 or 120 < a < 240
        if y > 2.3 and z > 1.25 and 30 < a < 150:
            return 'GLASS'
        return 'WHITE'
    loft(B, rings, house)
    box(B, 0, 2.05, -2.4, 1.5, 0.95, 0.03, 'GLASS')                                        # the sliding doors aft
    box(B, 0, 2.05, -2.42, 0.04, 0.95, 0.03, 'CHROME')
    for s in (1, -1):
        box(B, s * 1.82, 2.52, -0.8, 0.03, 0.4, 2.6, 'GLASS')                              # the saloon's side windows
        box(B, s * 1.775, 2.5, 0.92, 0.03, 0.34, 0.66, 'GLASS')
        box(B, s * 1.84, 2.52, 0.48, 0.03, 0.42, 0.06, 'TRIM')
        box(B, s * 0.75, 2.42, -2.4, 0.5, 0.5, 0.03, 'GLASS')
    box(B, 0, 2.95, -0.5, 3.7, 0.1, 5.0, 'WHITE')                                          # the flybridge deck, over the cockpit
    box(B, 0, 2.88, -3.0, 3.5, 0.06, 0.05, 'TRIM')
    # the flybridge: console, wheel, a bench behind, a rail round it, the ladder up from the cockpit
    box(B, 0, 3.4, 1.2, 2.0, 0.8, 0.7, 'WHITE')
    box(B, 0, 3.86, 1.28, 2.0, 0.14, 0.6, 'TRIM', rot=(0.3, 0, 0))
    box(B, 0, 3.92, 1.15, 0.7, 0.24, 0.02, 'GLASS', rot=(-0.55, 0, 0))
    box(B, 0, 4.0, 1.55, 2.1, 0.3, 0.03, 'GLASS', rot=(-0.5, 0, 0))
    wheel(B, (0, 3.85, 0.72), 0.23, tilt=0.5)
    for s in (1, -1):
        cylinder(B, (s * 0.5, 3.25, 0.1), 'y', 0.07, 0.5, 'CHROME', seg=10)
        box(B, s * 0.5, 3.55, 0.1, 0.55, 0.12, 0.55, 'CUSHION')
        box(B, s * 0.5, 3.9, -0.15, 0.55, 0.6, 0.1, 'CUSHION', rot=(-0.12, 0, 0))
    box(B, 0, 3.22, -1.6, 2.8, 0.45, 0.6, 'WHITE')
    box(B, 0, 3.48, -1.6, 2.82, 0.1, 0.62, 'CUSHION')
    box(B, 0, 3.75, -1.88, 2.82, 0.45, 0.1, 'CUSHION')
    for s in (1, -1):
        rail(B, [(s * 1.8, 3.75, -2.9), (s * 1.8, 3.75, 1.4), (s * 1.3, 3.75, 1.95)], posts=(0, 1, 2), drop=0.75)
    rail(B, [(1.8, 3.75, -2.9), (0.6, 3.75, -2.9)], posts=(1,), drop=0.75)
    rail(B, [(-0.1, 3.75, -2.9), (-1.8, 3.75, -2.9)], posts=(0,), drop=0.75)
    ladder(B, (0.25, 1.1, -4.0), (0.25, 2.98, -2.95), 0.24, 6)
    # the tuna tower: four legs from the flybridge to a platform with a rail and a little top
    legs = [(1.35, -0.9), (-1.35, -0.9), (1.35, 0.9), (-1.35, 0.9)]
    for x, z in legs:
        tube(B, [(x, 3.0, z), (x * 0.75, 4.6, z * 0.75), (x * 0.42, 6.3, z * 0.42)], 0.04, 'CHROME', seg=8)
    for y, f in ((4.6, 0.75), (5.5, 0.58)):
        sq = [(1.35 * f, y, -0.9 * f), (1.35 * f, y, 0.9 * f), (-1.35 * f, y, 0.9 * f), (-1.35 * f, y, -0.9 * f), (1.35 * f, y, -0.9 * f)]
        tube(B, sq, 0.025, 'CHROME', seg=6, caps=False)
    box(B, 0, 6.32, 0, 1.2, 0.06, 0.85, 'WHITE')
    sq = [(0.62, 7.15, -0.45), (0.62, 7.15, 0.45), (-0.62, 7.15, 0.45), (-0.62, 7.15, -0.45), (0.62, 7.15, -0.45)]
    tube(B, sq, 0.025, 'CHROME', seg=6, caps=False)
    for x, z in ((0.62, -0.45), (0.62, 0.45), (-0.62, 0.45), (-0.62, -0.45)):
        tube(B, [(x, 6.33, z), (x, 7.6, z)], 0.025, 'CHROME', seg=6)
    box(B, 0, 7.65, 0, 1.45, 0.07, 1.15, 'CANVAS')
    box(B, 0, 6.85, 0.42, 0.9, 0.35, 0.25, 'WHITE')                                         # the tower's helm
    box(B, 0, 7.04, 0.4, 0.5, 0.12, 0.02, 'GLASS', rot=(-0.5, 0, 0))
    box(B, 0, 7.71, 0.1, 0.3, 0.06, 0.3, 'PLASTIC')                                         # radar dome on the top
    cylinder(B, (0, 7.8, 0.1), 'y', 0.28, 0.12, 'WHITE', seg=16)
    # outriggers, swept back from the tower's sides, with their spreaders
    for s in (1, -1):
        base = (s * 1.1, 4.7, -0.7)
        tip = (s * 2.7, 9.6, -4.0)
        tube(B, [base, tip], [0.045, 0.018], 'METAL', seg=6)
        mid = tuple(lerp(base[m], tip[m], 0.45) for m in range(3))
        tube(B, [(s * 1.35, 3.1, 0.2), mid], 0.016, 'METAL', seg=4)
        tube(B, [(s * 1.0, 6.3, -0.4), mid], 0.012, 'METAL', seg=4)
        cylinder(B, (base[0], base[1] - 0.05, base[2]), 'y', 0.07, 0.25, 'CHROME', seg=8)
    # the cockpit: fighting chair, a mezzanine seat against the saloon, rod holders, a livewell
    cylinder(B, (0, 1.32, -4.5), 'y', 0.13, 0.5, 'CHROME', seg=14)
    cylinder(B, (0, 1.1, -4.5), 'y', 0.32, 0.06, 'CHROME', seg=16)
    box(B, 0, 1.62, -4.5, 0.62, 0.14, 0.6, 'CUSHION')
    box(B, 0, 2.05, -4.22, 0.62, 0.75, 0.14, 'CUSHION', rot=(0.2, 0, 0))
    for s in (1, -1):
        tube(B, [(s * 0.36, 1.66, -4.25), (s * 0.38, 1.8, -4.5), (s * 0.36, 1.78, -4.75)], 0.03, 'CHROME', seg=6)
    tube(B, [(0.3, 1.25, -4.85), (0.3, 1.32, -5.15), (-0.3, 1.32, -5.15), (-0.3, 1.25, -4.85)], 0.025, 'CHROME', seg=6)
    cylinder(B, (0, 1.75, -4.78), 'y', 0.04, 0.14, 'CHROME', seg=8)                         # the gimbal
    box(B, 0, 1.3, -2.55, 3.4, 0.45, 0.45, 'WHITE')
    box(B, 0, 1.56, -2.6, 3.42, 0.08, 0.47, 'CUSHION')
    box(B, 1.3, 1.35, -5.6, 0.8, 0.55, 0.6, 'WHITE')
    box(B, 1.3, 1.64, -5.6, 0.82, 0.04, 0.62, 'TEAK')
    for s in (1, -1):
        for z in (-5.5, -4.4, -3.3):
            cylinder(B, (s * 1.98, 1.88, z), 'y', 0.035, 0.22, 'CHROME', seg=8)
        for z in (-0.4, 0.9):                                                               # rod holders on the saloon's sides
            tube(B, [(s * 1.85, 2.5, z), (s * 1.9, 2.75, z - 0.1)], 0.03, 'CHROME', seg=6)
    # the swim platform, the transom door, the twin inboards' exhausts and their running gear
    box(B, 0, 0.42, -6.42, 3.7, 0.1, 0.72, 'TEAK')
    for s in (1, -1):
        box(B, s * 1.5, 0.33, -6.15, 0.12, 0.12, 0.3, 'WHITE')
        cylinder(B, (s * 1.05, 0.6, -6.11), 'z', 0.11, 0.04, 'TRIM', seg=14)
    box(B, -1.25, 1.2, -6.1, 0.65, 0.8, 0.03, 'WHITE')
    for s in (1, -1):
        x = s * 0.82
        tube(B, [(x, -0.55, -1.8), (x, -0.98, -5.0)], 0.05, 'METAL', seg=8)
        box(B, x, -0.82, -4.4, 0.05, 0.38, 0.14, 'METAL', rot=(0.15, 0, 0))
        cylinder(B, (x, -1.0, -5.05), 'z', 0.09, 0.12, 'METAL', seg=10)
        for k in range(4):
            a = k * math.pi / 2 + 0.4
            box(B, x + math.cos(a) * 0.17, -1.0 + math.sin(a) * 0.17, -5.05, 0.13, 0.22, 0.03, 'METAL', rot=(0, 0.5, a))
        box(B, x, -0.82, -5.45, 0.05, 0.6, 0.42, 'METAL')
    # the foredeck: bow rail, anchor pulpit, hatch, side ports, lamps, cleats
    for s in (1, -1):
        path = []
        for i in range(8):
            z = lerp(1.5, 5.9, i / 7)
            t = t_of(z)
            path.append((s * max(hwz(z) - 0.12, 0.08), sz(z) + 0.6, z + 0.9 * t ** 3 * 0.9))
        rail(B, path, posts=(0, 2, 4, 6), drop=0.6)
    box(B, 0, 2.48, 6.4, 0.32, 0.12, 0.9, 'WHITE')
    box(B, 0, 2.45, 6.8, 0.1, 0.18, 0.2, 'METAL')
    box(B, 0, 2.18, 3.6, 0.8, 0.08, 0.8, 'GLASS')
    for s in (1, -1):
        for z in (2.6, 3.4, 4.2):
            t = t_of(z)
            c, sh = chine(t), sheer(t)
            box(B, s * (hw(t) * 1.03 + 0.012), c + (sh - c) * 0.62, z, 0.03, 0.11, 0.36, 'GLASS')
        box(B, s * 1.82, 2.95, 1.85, 0.06, 0.07, 0.12, 'GLOW_R' if s > 0 else 'GLOW_G')
        for z in (-5.7, -2.6, 4.8):
            t = t_of(z)
            box(B, s * (hw(t) - 0.05), sz(z) + 0.05, z, 0.06, 0.05, 0.22, 'CHROME')
    box(B, 0, 7.92, 0.1, 0.06, 0.06, 0.06, 'GLOW_W')
    box(B, 0, 1.1, -6.12, 0.08, 0.05, 0.03, 'GLOW_W')
    body = finish(B.obj())
    export('sportfish', levels({'body': body}, ratios=(1, 0.3, 0.07)))

# ------------------------------------------------------------------ the sloop (9.1 m)
def sailboat():
    reset()
    B = Part('body')
    L, z0 = 9.1, -4.4
    hw = lambda t: 1.5 * (0.82 + 0.18 * math.sin(min(1, t / 0.45) * math.pi / 2) if t < 0.45 else math.cos((t - 0.45) / 0.55 * math.pi / 2) ** 0.75)
    keel = lambda t: -0.42 + (0.45 * (1 - t / 0.25) if t < 0.25 else 0) + 0.85 * max(0, t - 0.7) ** 2 * 6
    sheer = lambda t: 1.0 + 0.36 * t ** 2.4
    ts = [i / 24 for i in range(25)]
    hull(B, L, z0, ts, hw, keel, sheer, stripes(0.04, 0.13, (lambda t: sheer(t) - 0.18, lambda t: sheer(t) - 0.1, 'ACCENT')),
         rake=0.7, flare=0.04, cuts=lambda t: [0.04, 0.13, sheer(t) - 0.18, sheer(t) - 0.1])
    t_of = lambda z: (z - z0) / L
    hwz = lambda z: hw(t_of(z))
    sz = lambda z: sheer(t_of(z))
    # the deck (the cockpit well aft of the trunk), the toe rail
    zs = [z0 + 0.02, -4.0, -3.98, -3.2, -2.4, -1.4, -1.38, -0.8] + [lerp(-0.8, z0 + L * 0.97, i / 12) for i in range(1, 13)]
    floor = lambda z: 0.6 if -3.99 < z < -1.39 else sz(z) - 0.06
    well = lambda z: -3.99 < z < -1.39
    deck(B, zs, lambda z: hwz(z) - (0.42 if well(z) else 0.06), floor, lambda z: sz(z) - 0.04, capw=lambda z: 0.4 if well(z) else 0.04,
         floormat='DECK', wallmat='WHITE', capmat='DECK')
    for s in (1, -1):
        box(B, s * (hwz(-2.6) - 0.28), sz(-2.6) - 0.25, -2.7, 0.42, 0.05, 2.5, 'TEAK')        # the cockpit seats
        box(B, s * (hwz(-2.6) - 0.5), sz(-2.6) - 0.12, -2.7, 0.04, 0.28, 2.5, 'WHITE')
        path = [(s * (hwz(z) - 0.02), sz(z) + 0.03, z) for z in [lerp(-4.3, 4.4, i / 14) for i in range(15)]]
        tube(B, path, 0.035, 'TEAK', seg=5)
    box(B, 0, 0.62, -4.0, 1.4, 0.4, 0.04, 'WHITE')
    # the cabin trunk with its ports and the companionway
    S = [(-1.4, 1.2, 2.1, 0.86, 4.0), (-0.6, 1.24, 2.2, 0.9, 4.0), (0.8, 1.22, 2.0, 0.84, 4.0), (1.7, 1.18, 1.6, 0.72, 3.4), (2.3, 1.12, 1.0, 0.56, 3.0)]
    rings = [ring(0, cy, z, w, h, e, 28) for z, cy, w, h, e in refine(S, 1)]
    loft(B, rings, lambda c, n: 'WHITE')
    for s in (1, -1):
        for z, ln in ((-0.9, 0.42), (-0.2, 0.62), (0.6, 0.42), (1.3, 0.28)):
            w = 1.1 if z < 1 else 0.95 if z < 1.5 else 0.8
            box(B, s * (w - 0.02 + (0.0 if z < 0.9 else -0.08)), 1.38, z, 0.04, 0.12, ln, 'GLASS')
    box(B, 0, 1.4, -1.42, 0.6, 0.55, 0.05, 'TEAK')
    box(B, 0, 1.68, -1.0, 0.7, 0.05, 0.85, 'WHITE')
    box(B, 0, 1.7, 0.9, 0.55, 0.06, 0.55, 'GLASS')
    for s in (1, -1):
        cylinder(B, (s * 0.7, 1.72, -1.2), 'y', 0.08, 0.14, 'CHROME', seg=12)               # winches by the companionway
        cylinder(B, (s * (hwz(-2.0) - 0.2), sz(-2.0) + 0.08, -2.0), 'y', 0.1, 0.18, 'CHROME', seg=12)
        tube(B, [(s * 0.5, 1.68, 0.2), (s * 0.5, 1.72, 1.3)], 0.018, 'TEAK', seg=5)          # handrails
    # the keel (a fin with a bulb) and the rudder
    fin(B, 0.55, -0.35, -0.3, -1.62, 1.35, 0.95, 0.25, 0.16, 'BOTTOM')
    bulb = [ring(0, -1.72, z, w, w * 0.8, 2.0, 12) for z, w in [(0.6, 0.06), (0.4, 0.28), (-0.2, 0.34), (-0.7, 0.2), (-0.95, 0.04)]]
    loft(B, bulb, lambda c, n: 'BOTTOM')
    fin(B, -3.4, -3.75, 0.0, -1.25, 0.65, 0.45, 0.2, 0.09, 'BOTTOM')
    # the mast with spreaders, the boom with its sail cover, the furled jib on the forestay
    mz = 1.5
    tube(B, [(0, 1.6, mz), (0, 7.0, mz), (0, 12.9, mz)], [0.1, 0.085, 0.055], 'METAL', seg=10)
    box(B, 0, 7.4, mz, 1.85, 0.05, 0.07, 'METAL')
    box(B, 0, 12.95, mz - 0.05, 0.1, 0.08, 0.3, 'METAL')
    tube(B, [(0, 2.25, mz - 0.1), (0, 2.25, -3.55)], 0.06, 'METAL', seg=8)
    cover = [ring(0, 2.42 - 0.04 * f, lerp(mz - 0.15, -3.2, f), 0.26 - 0.1 * f, 0.36 - 0.12 * f, 2.2, 10) for f in (0.0, 0.05, 0.3, 0.6, 0.9, 1.0)]
    cover[0] = ring(0, 2.4, mz - 0.15, 0.16, 0.2, 2.2, 10); cover[-1] = ring(0, 2.38, -3.2, 0.1, 0.14, 2.2, 10)
    loft(B, cover, lambda c, n: 'CANVAS')
    top, bow, stern = (0, 12.75, mz), (0, 1.5, 4.55), (0, 1.12, -4.35)
    tube(B, [bow, top], 0.01, 'METAL', seg=4)
    furl = [tuple(lerp(bow[m], top[m], f) for m in range(3)) for f in (0.03, 0.08, 0.5, 0.88, 0.92)]
    tube(B, furl, [0.03, 0.075, 0.065, 0.04, 0.02], 'CANVAS', seg=8)
    cylinder(B, (0, 1.55, 4.5), 'y', 0.07, 0.16, 'METAL', seg=10)
    tube(B, [top, (0, 12.9, mz - 0.1), stern], 0.009, 'METAL', seg=4)
    for s in (1, -1):
        chain = (s * (hwz(mz) - 0.08), sz(mz) + 0.02, mz)
        tube(B, [chain, (s * 0.92, 7.42, mz), (s * 0.06, 12.4, mz)], 0.009, 'METAL', seg=4)
        tube(B, [(s * (hwz(mz + 0.5) - 0.08), sz(mz + 0.5) + 0.02, mz + 0.5), (s * 0.08, 7.2, mz)], 0.008, 'METAL', seg=4)
        tube(B, [(s * (hwz(mz - 0.6) - 0.08), sz(mz - 0.6) + 0.02, mz - 0.6), (s * 0.08, 7.2, mz)], 0.008, 'METAL', seg=4)
    tube(B, [(0, 2.2, -3.4), (0, 1.0, -3.6)], 0.01, 'METAL', seg=4)                         # the mainsheet
    # the pulpit, the pushpit, stanchions with two lifelines
    pul = [(s * 0.42, 1.98, 3.75) for s in (1,)] + [(0.3, 2.0, 4.3), (0, 2.0, 4.45), (-0.3, 2.0, 4.3), (-0.42, 1.98, 3.75)]
    tube(B, pul, 0.02, 'CHROME', seg=6)
    for p in (pul[0], pul[2], pul[-1]):
        tube(B, [(p[0], sz(p[2]) - 0.02, p[2]), p], 0.018, 'CHROME', seg=6, caps=False)
    psh = [(0.9, 1.75, -3.6), (1.05, 1.75, -4.1), (0.4, 1.75, -4.28), (-0.4, 1.75, -4.28), (-1.05, 1.75, -4.1), (-0.9, 1.75, -3.6)]
    tube(B, psh, 0.02, 'CHROME', seg=6)
    for p in (psh[0], psh[1], psh[2], psh[3], psh[4], psh[5]):
        tube(B, [(p[0], sz(p[2]) - 0.02, p[2]), p], 0.018, 'CHROME', seg=6, caps=False)
    for s in (1, -1):
        st = [-2.6, -1.2, 0.3, 1.8, 3.0]
        pts = []
        for z in st:
            x = s * (hwz(z) - 0.1)
            tube(B, [(x, sz(z), z), (x, sz(z) + 0.65, z)], 0.015, 'CHROME', seg=5, caps=False)
            pts.append((x, sz(z) + 0.65, z))
        for dy in (0.0, -0.32):
            tube(B, [(s * 0.9, 1.75 + dy, -3.6)] + [(p[0], p[1] + dy, p[2]) for p in pts] + [(s * 0.42, 1.98 + dy * 0.8, 3.75)], 0.006, 'METAL', seg=4, caps=False)
    # the wheel on its pedestal, a table, the outboard bracket's absence (an inboard diesel): a log
    cylinder(B, (0, 0.95, -3.3), 'y', 0.08, 0.7, 'WHITE', seg=12)
    box(B, 0, 1.33, -3.3, 0.22, 0.14, 0.18, 'TRIM')
    wheel(B, (0, 1.32, -3.48), 0.5, tilt=0.05, mat='CHROME')
    tube(B, [(0.0, 1.0, -3.15), (0.0, 1.0, -2.3)], 0.025, 'CHROME', seg=6)
    box(B, 0, 0.95, -2.3, 0.5, 0.04, 0.6, 'TEAK')
    for s in (1, -1):
        box(B, s * 0.45, 1.68, 3.95, 0.06, 0.06, 0.08, 'GLOW_R' if s > 0 else 'GLOW_G')
        for z in (-3.9, 3.5):
            box(B, s * (hwz(z) - 0.12), sz(z) + 0.03, z, 0.05, 0.04, 0.16, 'CHROME')
    box(B, 0, 12.98, mz, 0.05, 0.06, 0.05, 'GLOW_W')
    box(B, 0, 1.78, -4.22, 0.05, 0.05, 0.05, 'GLOW_W')
    body = finish(B.obj())
    export('sailboat', levels({'body': body}, ratios=(1, 0.3, 0.07)))

# ------------------------------------------------------------------ the personal watercraft (3.3 m)
def jetski():
    reset()
    B = Part('body')
    L, z0 = 3.3, -1.62
    hw = lambda t: 0.6 * (1 if t < 0.55 else math.cos((t - 0.55) / 0.45 * math.pi / 2) ** 0.6)
    keel = lambda t: -0.2 + 0.08 * t + 0.4 * max(0, t - 0.7) ** 2 * 6
    sheer = lambda t: 0.38 + 0.12 * t + 0.25 * max(0, t - 0.6) ** 1.5
    chine = lambda t: -0.08 + 0.06 * t + 0.25 * max(0, t - 0.7)
    hull(B, L, z0, [i / 18 for i in range(19)], hw, keel, sheer, lambda c, t: 'BOTTOM' if c[1] < 0.0 else 'NAVY' if c[1] < 0.08 else 'WHITE',
         chine=chine, rake=0.35, flare=0.04, transom='PLASTIC', cuts=lambda t: [0.0, 0.08])
    t_of = lambda z: (z - z0) / L
    zs = [lerp(z0 + 0.02, 1.4, i / 10) for i in range(11)]
    deck(B, zs, lambda z: hw(t_of(z)) - 0.06, lambda z: 0.36, lambda z: sheer(t_of(z)) - 0.02, capw=0.07, floormat='RUBBER', wallmat='PAINT', capmat='PAINT')
    # the body down the middle: the engine cover under the seat, the hood and the nose
    S = [(-1.6, 0.42, 0.62, 0.22, 3.0), (-1.2, 0.5, 0.64, 0.36, 3.0), (-0.4, 0.55, 0.62, 0.46, 3.0), (0.25, 0.6, 0.66, 0.5, 2.8),
         (0.6, 0.66, 0.98, 0.58, 2.5), (1.0, 0.64, 1.05, 0.5, 2.4), (1.35, 0.58, 0.82, 0.38, 2.2), (1.62, 0.54, 0.36, 0.2, 2.0), (1.72, 0.52, 0.08, 0.06, 2.0)]
    rings = [ring(0, cy, z, w, h, e, 24) for z, cy, w, h, e in refine(S, 1)]
    def body(c, n):
        x, y, z = c
        a = ANGLE[0]
        if z > 0.55 and 65 < a < 115:
            return 'TRIM'                                    # the dark top of the hood
        if z > 0.3 and (12 < a < 40 or 140 < a < 168):
            return 'NAVY'                                    # a band along the hood's sides
        return 'PAINT'
    loft(B, rings, body)
    # the seat: a long saddle, a strap across it, a grab handle behind
    S = [(-1.45, 0.78, 0.36, 0.1, 2.4), (-1.35, 0.8, 0.44, 0.18, 2.6), (-0.4, 0.84, 0.46, 0.2, 2.8), (0.25, 0.86, 0.42, 0.2, 2.6), (0.45, 0.88, 0.3, 0.16, 2.4)]
    loft(B, [ring(0, cy, z, w, h, e, 16) for z, cy, w, h, e in refine(S, 1)], lambda c, n: 'CLOTH')
    box(B, 0, 0.935, -0.55, 0.44, 0.02, 0.05, 'TRIM')
    tube(B, [(0.2, 0.8, -1.5), (0.22, 0.9, -1.62), (-0.22, 0.9, -1.62), (-0.2, 0.8, -1.5)], 0.02, 'TRIM', seg=6)
    # the handlebar on its column, grips, the gauge pod, mirrors
    tube(B, [(0, 0.85, 0.75), (0, 1.0, 0.6)], 0.05, 'TRIM', seg=8)
    bar = [(0.4, 1.06, 0.5), (0.25, 1.04, 0.56), (0, 1.02, 0.6), (-0.25, 1.04, 0.56), (-0.4, 1.06, 0.5)]
    tube(B, bar, 0.018, 'CHROME', seg=6)
    for s in (1, -1):
        tube(B, [(s * 0.3, 1.05, 0.53), (s * 0.43, 1.07, 0.49)], 0.03, 'RUBBER', seg=8)
        tube(B, [(s * 0.38, 0.82, 0.88), (s * 0.44, 0.92, 0.86)], 0.012, 'TRIM', seg=4)
        box(B, s * 0.46, 0.95, 0.86, 0.12, 0.07, 0.03, 'GLASS', rot=(0, s * 0.3, 0))
    box(B, 0, 0.98, 0.76, 0.24, 0.09, 0.12, 'TRIM', rot=(0.5, 0, 0))
    box(B, 0, 1.02, 0.74, 0.18, 0.05, 0.01, 'GLASS', rot=(-0.7, 0, 0))
    # the pump nozzle under the stern, the ride plate, sponsons, the reboarding step, lamps
    cylinder(B, (0, 0.06, -1.62), 'z', 0.1, 0.18, 'METAL', seg=12, r2=0.08)
    cylinder(B, (0, 0.06, -1.78), 'z', 0.075, 0.16, 'TRIM', seg=12, r2=0.06)
    box(B, 0, -0.14, -1.4, 0.46, 0.03, 0.5, 'METAL')
    for s in (1, -1):
        box(B, s * 0.6, 0.0, -1.2, 0.05, 0.08, 0.5, 'PLASTIC')
    box(B, 0, 0.24, -1.72, 0.4, 0.04, 0.16, 'TRIM')
    for s in (1, -1):
        box(B, s * 0.25, 0.71, 1.42, 0.05, 0.04, 0.08, 'GLOW_R' if s > 0 else 'GLOW_G')
    body = finish(B.obj())
    export('jetski', levels({'body': body}, ratios=(1, 0.3, 0.08)))

# ------------------------------------------------------------------ the flats skiff (5.4 m)
def skiff():
    reset()
    B = Part('body')
    L, z0 = 5.4, -2.7
    hw = lambda t: 1.0 * (1 if t < 0.5 else math.cos((t - 0.5) / 0.5 * math.pi / 2) ** 0.65)
    keel = lambda t: -0.17 + 0.05 * t + 0.32 * max(0, t - 0.75) ** 2 * 10
    sheer = lambda t: 0.58 + 0.2 * t ** 2.2
    chine = lambda t: -0.1 + 0.08 * t + 0.2 * max(0, t - 0.75)
    hull(B, L, z0, [i / 28 for i in range(29)], hw, keel, sheer, stripes(0.03, 0.09), chine=chine, rake=0.45, flare=0.05, cuts=lambda t: [0.03, 0.09])
    t_of = lambda z: (z - z0) / L
    hwz = lambda z: hw(t_of(z))
    sz = lambda z: sheer(t_of(z))
    zs = [z0 + 0.02, -2.2, -2.18] + [lerp(-2.18, 1.0, i / 6) for i in range(1, 7)] + [1.02] + [lerp(1.02, z0 + L * 0.96, i / 6) for i in range(1, 7)]
    # a low cockpit, a casting deck forward and a deck over the stern for the motor well
    floor = lambda z: sz(z) - 0.05 if z > 1.01 or z < -2.19 else 0.35
    deck(B, zs, lambda z: hwz(z) - 0.1, floor, lambda z: sz(z) - 0.02, capw=0.1, floormat='DECK', wallmat='WHITE', capmat='WHITE')
    box(B, 0, 0.72, 1.9, 0.8, 0.04, 0.6, 'WHITE')                                           # hatch on the casting deck
    box(B, 0, 0.58, -2.45, 0.6, 0.35, 0.35, 'WHITE')
    # a small console with a grab rail, a cooler seat behind it
    box(B, 0, 0.78, 0.1, 0.62, 0.86, 0.5, 'WHITE')
    box(B, 0, 1.24, 0.2, 0.62, 0.08, 0.35, 'TRIM', rot=(0.4, 0, 0))
    box(B, 0, 1.3, 0.12, 0.25, 0.12, 0.02, 'GLASS', rot=(-0.6, 0, 0))
    wheel(B, (0.05, 1.22, -0.18), 0.16, tilt=0.6)
    rail(B, [(0.34, 1.0, 0.35), (0.34, 1.42, 0.35), (-0.34, 1.42, 0.35), (-0.34, 1.0, 0.35)], r=0.018)
    box(B, 0, 0.58, -0.75, 0.75, 0.42, 0.45, 'WHITE')
    box(B, 0, 0.81, -0.75, 0.77, 0.06, 0.47, 'CUSHION')
    # the poling platform over the motor, on four legs, a step in its frame
    for s in (1, -1):
        tube(B, [(s * 0.55, 0.36, -1.95), (s * 0.32, 1.75, -2.45)], 0.022, 'ALU', seg=6)
        tube(B, [(s * 0.5, sz(-2.6) - 0.04, -2.55), (s * 0.32, 1.75, -3.0)], 0.022, 'ALU', seg=6)
    box(B, 0, 1.78, -2.72, 0.72, 0.05, 0.64, 'TEAK')
    tube(B, [(0.44, 1.05, -2.2), (-0.44, 1.05, -2.2)], 0.02, 'ALU', seg=6)
    # the push pole in clips along the left gunwale, its foot forked
    pa, pb = (0.86, sz(-2.6) + 0.05, -2.75), (0.3, sz(2.4) + 0.06, 3.35)
    tube(B, [pa, pb], 0.02, 'PLASTIC', seg=6)
    for dx in (0.03, -0.03):
        tube(B, [pb, (pb[0] + dx - 0.03, pb[1], pb[2] + 0.18), (pb[0] + dx * 2 - 0.04, pb[1] + 0.03, pb[2] + 0.26)], 0.012, 'TRIM', seg=4)
    for f in (0.15, 0.5, 0.78):
        p = [lerp(pa[m], pb[m], f) for m in range(3)]
        box(B, p[0], p[1] - 0.03, p[2], 0.07, 0.07, 0.05, 'TRIM')
    # rods in holders on the console's sides and the gunwales, trim tabs on the transom
    for s in (1, -1):
        for k, (x, y, z, dz) in enumerate(((s * 0.32, 0.9, 0.0, -0.9), (s * (hwz(-1.2) - 0.1), sz(-1.2), -1.2, -1.6))):
            tube(B, [(x, y - 0.15, z), (x * 1.04, y + 0.15, z - 0.1)], 0.025, 'TRIM', seg=6)
            tube(B, [(x * 1.04, y + 0.15, z - 0.1), (x * 1.12, y + 1.9, z + dz)], [0.012, 0.005], 'PLASTIC', seg=4)
            cylinder(B, (x * 1.04, y + 0.32, z - 0.17), 'z', 0.04, 0.06, 'METAL', seg=8)
        box(B, s * 0.62, -0.06, -2.82, 0.3, 0.03, 0.22, 'METAL')
    box(B, 0, 0.98, 0.36, 0.5, 0.04, 0.02, 'GLASS')
    # the outboard, a trolling motor on the bow, cleats and lamps
    outboard(B, 0, -3.15, sz(0) - 0.12, s=0.72)
    tube(B, [(-0.25, sz(2.3) + 0.02, 2.3), (-0.25, sz(2.3) + 0.05, 2.75)], 0.03, 'TRIM', seg=6)
    box(B, -0.25, sz(2.3) + 0.08, 2.4, 0.16, 0.12, 0.3, 'PLASTIC')
    for s in (1, -1):
        box(B, s * 0.25, sz(2.6) + 0.02, 2.65, 0.06, 0.04, 0.06, 'GLOW_R' if s > 0 else 'GLOW_G')
        for z in (-2.5, 2.2):
            box(B, s * (hwz(z) - 0.06), sz(z) + 0.02, z, 0.05, 0.03, 0.14, 'CHROME')
    tube(B, [(-0.5, sz(-2.5), -2.62), (-0.5, sz(-2.5) + 0.85, -2.62)], 0.012, 'CHROME', seg=5)
    box(B, -0.5, sz(-2.5) + 0.88, -2.62, 0.04, 0.05, 0.04, 'GLOW_W')
    body = finish(B.obj())
    export('skiff', levels({'body': body}, ratios=(1, 0.3, 0.08)))

# ------------------------------------------------------------------ the motor yacht (15.5 m)
def cruiser():
    reset()
    B = Part('body')
    L, z0 = 15.5, -7.6
    hw = lambda t: 2.3 * (1 if t < 0.5 else math.cos((t - 0.5) / 0.5 * math.pi / 2) ** 0.7)
    keel = lambda t: -1.0 + 0.25 * t + 1.9 * max(0, t - 0.8) ** 2 * 7
    sheer = lambda t: 1.9 + 0.7 * t ** 2.4
    chine = lambda t: -0.25 + 0.3 * t + 0.6 * max(0, t - 0.72) ** 1.5
    ts = [i / 28 for i in range(29)]
    t_of = lambda z: (z - z0) / L
    hull(B, L, z0, ts, hw, keel, sheer, stripes(0.05, 0.22, (lambda t: chine(t) + (sheer(t) - chine(t)) * 0.5, lambda t: chine(t) + (sheer(t) - chine(t)) * 0.62, 'GLASS')),
         chine=chine, rake=1.0, flare=0.06, cuts=lambda t: [0.05, 0.22, chine(t) + (sheer(t) - chine(t)) * 0.5, chine(t) + (sheer(t) - chine(t)) * 0.62])
    hwz = lambda z: hw(t_of(z))
    sz = lambda z: sheer(t_of(z))
    # a low aft deck, the saloon and the side decks higher, the foredeck rising
    zs = [z0 + 0.02] + [lerp(z0, -5.0, i / 4) for i in range(1, 5)] + [-4.98] + [lerp(-4.98, z0 + L * 0.97, i / 18) for i in range(1, 19)]
    floor = lambda z: 1.3 if z < -4.99 else 1.75 + 0.4 * max(0, t_of(z) - 0.45)
    deck(B, zs, lambda z: hwz(z) - 0.14 - 0.5 * max(0, t_of(z) - 0.85), floor, lambda z: max(floor(z) + 0.05, sz(z) - 0.02) + (0.25 if z < -4.99 else 0),
         capw=0.16, floormat=lambda z: 'TEAK' if z < -4.99 else 'DECK', wallmat='WHITE', capmat='WHITE')
    # the superstructure: saloon with long dark windows, a raked windscreen, side decks round it
    S = [(-5.06, 2.35, 3.6, 2.2, 8.0), (-5.0, 2.35, 3.7, 2.2, 8.0), (-2.0, 2.35, 3.7, 2.2, 8.0), (1.0, 2.35, 3.65, 2.2, 8.0),
         (2.3, 2.3, 3.5, 2.06, 6.0), (3.3, 2.15, 3.1, 1.7, 5.0), (4.0, 1.95, 2.4, 1.26, 4.0), (4.4, 1.85, 1.4, 0.9, 3.0)]
    rings = [ring(0, cy, z, w, h, e, 36) for z, cy, w, h, e in refine(S, 1)]
    def house(c, n):
        x, y, z = c
        a = ANGLE[0]
        if y > 2.7 and z > 2.1 and 30 < a < 150:
            return 'GLASS'
        return 'WHITE'
    loft(B, rings, house)
    for s in (1, -1):
        box(B, s * 1.865, 2.85, -1.8, 0.03, 0.62, 5.6, 'GLASS')                            # the saloon's long windows
        box(B, s * 1.80, 2.85, 1.85, 0.03, 0.5, 1.4, 'GLASS')
        for z in (-3.6, -1.8, 0.0):
            box(B, s * 1.875, 2.85, z, 0.03, 0.64, 0.05, 'TRIM')
    box(B, 0, 2.5, -5.1, 2.4, 1.6, 0.03, 'GLASS')                                          # the doors to the aft deck
    box(B, 0, 2.5, -5.12, 0.04, 1.6, 0.03, 'CHROME')
    # the flybridge: deck over the aft deck, helm, an L of seats, a hardtop on posts, a rail
    box(B, 0, 3.5, -2.3, 3.9, 0.1, 6.8, 'WHITE')
    box(B, 0, 3.42, -5.7, 3.7, 0.06, 0.05, 'TRIM')
    box(B, 0, 3.95, 0.4, 1.6, 0.8, 0.7, 'WHITE')
    box(B, 0, 4.4, 0.5, 1.6, 0.12, 0.55, 'TRIM', rot=(0.3, 0, 0))
    box(B, 0, 4.5, 0.85, 1.9, 0.32, 0.03, 'GLASS', rot=(-0.5, 0, 0))
    wheel(B, (-0.3, 4.38, -0.05), 0.22, tilt=0.5)
    for x in (-0.35, 0.45):
        cylinder(B, (x, 3.8, -0.7), 'y', 0.07, 0.5, 'CHROME', seg=10)
        box(B, x, 4.1, -0.7, 0.55, 0.12, 0.55, 'CUSHION')
        box(B, x, 4.45, -0.95, 0.55, 0.6, 0.1, 'CUSHION', rot=(-0.12, 0, 0))
    box(B, 1.45, 3.78, -3.2, 0.6, 0.45, 3.2, 'WHITE')
    box(B, 1.45, 4.04, -3.2, 0.62, 0.1, 3.22, 'CUSHION')
    box(B, 1.72, 4.3, -3.2, 0.1, 0.5, 3.22, 'CUSHION')
    box(B, 0.2, 3.78, -4.6, 2.2, 0.45, 0.6, 'WHITE')
    box(B, 0.2, 4.04, -4.6, 2.22, 0.1, 0.62, 'CUSHION')
    cylinder(B, (0.2, 3.85, -3.2), 'y', 0.06, 0.6, 'CHROME', seg=10)
    box(B, 0.2, 4.17, -3.2, 1.0, 0.05, 1.6, 'TEAK')
    for x, z in ((1.7, -0.9), (-1.7, -0.9), (1.7, -4.2), (-1.7, -4.2)):
        tube(B, [(x, 3.55, z), (x * 0.95, 5.5, z)], 0.04, 'WHITE', seg=8)
    box(B, 0, 5.56, -2.4, 3.6, 0.1, 4.0, 'WHITE')
    box(B, 0, 5.5, -0.35, 3.4, 0.1, 0.2, 'TRIM')
    box(B, 0, 5.75, -1.6, 0.25, 0.35, 0.25, 'WHITE')                                       # radar arch on the hardtop
    cylinder(B, (0, 6.0, -1.6), 'y', 0.32, 0.14, 'WHITE', seg=16)
    tube(B, [(0.5, 5.6, -1.2), (0.5, 7.4, -1.25)], 0.02, 'WHITE', seg=6)
    for s in (1, -1):
        rail(B, [(s * 1.9, 4.35, -5.6), (s * 1.9, 4.35, 0.6), (s * 1.3, 4.35, 1.1)], posts=(0, 1, 2), drop=0.8)
    ladder(B, (-1.1, 1.35, -6.1), (-1.1, 3.55, -5.7), 0.25, 7)
    # the aft deck: a bench across the transom, a table, the swim platform with its steps
    box(B, 0, 1.55, -7.25, 3.6, 0.5, 0.55, 'WHITE')
    box(B, 0, 1.83, -7.25, 3.62, 0.1, 0.57, 'CUSHION')
    box(B, 0, 2.1, -7.5, 3.62, 0.5, 0.1, 'CUSHION')
    cylinder(B, (0, 1.65, -6.1), 'y', 0.06, 0.7, 'CHROME', seg=10)
    box(B, 0, 2.02, -6.1, 1.4, 0.05, 0.8, 'TEAK')
    box(B, 0, 0.45, -8.0, 4.4, 0.12, 0.85, 'TEAK')
    for s in (1, -1):
        box(B, s * 1.6, 0.85, -7.62, 0.5, 0.06, 0.3, 'TEAK')
        box(B, s * 1.6, 1.15, -7.62, 0.5, 0.06, 0.3, 'TEAK')
        cylinder(B, (s * 1.25, 0.65, -7.61), 'z', 0.12, 0.04, 'TRIM', seg=14)
        x = s * 0.9
        tube(B, [(x, -0.6, -2.5), (x, -1.05, -6.4)], 0.06, 'METAL', seg=8)
        box(B, x, -0.9, -5.8, 0.05, 0.4, 0.15, 'METAL', rot=(0.15, 0, 0))
        cylinder(B, (x, -1.07, -6.45), 'z', 0.1, 0.12, 'METAL', seg=10)
        for k in range(4):
            a = k * math.pi / 2 + 0.4
            box(B, x + math.cos(a) * 0.2, -1.07 + math.sin(a) * 0.2, -6.45, 0.15, 0.26, 0.03, 'METAL', rot=(0, 0.5, a))
        box(B, x, -0.9, -6.9, 0.05, 0.65, 0.5, 'METAL')
    # the foredeck: a sunpad, hatches, bow rail, anchor, cleats, lamps
    box(B, 0, 2.05 + 0.15, 5.3, 2.4, 0.18, 1.8, 'CUSHION')
    box(B, 0, 2.45, 4.75, 2.4, 0.3, 0.18, 'CUSHION', rot=(-0.4, 0, 0))
    box(B, 0, 2.38, 6.6, 0.6, 0.06, 0.6, 'GLASS')
    for s in (1, -1):
        path = []
        for i in range(9):
            z = lerp(2.5, 7.4, i / 8)
            t = t_of(z)
            path.append((s * max(hwz(z) - 0.14 - 0.5 * max(0, t - 0.85), 0.08), sz(z) + 0.65, z + 1.0 * t ** 3))
        rail(B, path, posts=(0, 2, 4, 6, 8), drop=0.65)
        box(B, s * 1.9, 3.6, 0.9, 0.06, 0.07, 0.14, 'GLOW_R' if s > 0 else 'GLOW_G')
        for z in (-7.0, -4.8, 0.5, 5.6):
            box(B, s * (hwz(z) - 0.05), sz(z) + (0.27 if z < -4.99 else 0.04), z, 0.06, 0.05, 0.24, 'CHROME')
    box(B, 0, 2.7, 8.25, 0.32, 0.14, 0.9, 'WHITE')
    box(B, 0, 2.62, 8.65, 0.12, 0.22, 0.24, 'METAL')
    box(B, 0, 7.45, -1.25, 0.06, 0.06, 0.06, 'GLOW_W')
    box(B, 0, 1.3, -7.62, 0.08, 0.05, 0.03, 'GLOW_W')
    body = finish(B.obj())
    export('cruiser', levels({'body': body}, ratios=(1, 0.3, 0.07)))

for name in WANT:
    {'heli': heli, 'lightplane': lightplane, 'boat': boat, 'pontoon': pontoon, 'sportfish': sportfish,
     'sailboat': sailboat, 'jetski': jetski, 'skiff': skiff, 'cruiser': cruiser}[name]()
