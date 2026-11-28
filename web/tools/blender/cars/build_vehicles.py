# The modelled vehicles that are not grown by the car generator: the police helicopter,
# the light aircraft and the centre-console boat. Original designs made from script with
# Blender's Python module (bpy), headless:
#
#   python build_vehicles.py <out dir> [heli,lightplane,boat]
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

for name in WANT:
    {'heli': heli, 'lightplane': lightplane, 'boat': boat}[name]()
