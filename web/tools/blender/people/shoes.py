# Six pairs of shoes for the people, original designs built here around the feet of the CC0
# MakeHuman base mesh, replacing the pack's shoes under the same names (so every shoe in the
# shops, web/src/game/styledata.js, and every townsperson keeps working):
#   shoes01  loafers        low, smooth leather, a moccasin seam round the toe, thin sole
#   shoes02  running shoes  padded collar, laces, a thick two-tone sole with a tread
#   shoes03  work boots     a shaft over the ankle, laces with eyelets, toe cap, lugged sole
#   shoes04  leather shoes  low, laced, a toe cap seam, a separate heel
#   shoes05  trainers       laced, a thick cupped sole, perforated toe
#   shoes06  canvas shoes   laced canvas, a rubber sole with a rubber toe cap and stripe
# Each shoe is a loft of cross sections measured from the foot (a superellipse round the
# foot's points, a few millimetres off them), a shaft for the boot, subdivided once; colours
# and details (sole, seams, stitches, laces, tread) are painted onto a dense copy from the
# positions and baked into the shoe's own texture with its ambient occlusion. A lighter copy
# (Blender's decimation) is the mid level. Exported as web/models/people/shoes.glb: one mesh
# per shoe and level, the left and right foot together, with the fitting to the base mesh in
# custom attributes (_REFS: three base vertices, _BARY: their weights, _OFF: the offset) as
# the game's fitted meshes have it (web/src/game/humanpack.js).
#   /tmp/bpyenv/bin/python web/tools/blender/people/shoes.py
import os, sys, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

TEX = 256
DESIGNS = {
    #           collar above sole (dm), sole (dm), toe beyond toes, pad, colours (upper, sole, accent), extras
    'shoes01': dict(collar=0.62, sole=0.10, toe=0.16, pad=0.07, upper=(0.42, 0.26, 0.15), sole_c=(0.16, 0.11, 0.08), accent=(0.30, 0.18, 0.10), laces=False, moc=True, heel=0.05, shine=0.25),
    'shoes02': dict(collar=0.78, sole=0.24, toe=0.18, pad=0.075, upper=(0.48, 0.49, 0.51), sole_c=(0.92, 0.92, 0.90), accent=(0.30, 0.31, 0.33), laces=True, mid=True, tread=True, padcollar=True),
    'shoes03': dict(collar=1.3, sole=0.22, toe=0.18, pad=0.08, upper=(0.13, 0.12, 0.12), sole_c=(0.07, 0.07, 0.07), accent=(0.24, 0.20, 0.15), laces=True, eyelets=True, cap=True, tread=True, boot=True),
    'shoes04': dict(collar=0.62, sole=0.10, toe=0.20, pad=0.07, upper=(0.09, 0.09, 0.09), sole_c=(0.05, 0.05, 0.05), accent=(0.14, 0.14, 0.14), laces=True, cap=True, heel=0.08, shine=0.35),
    'shoes05': dict(collar=0.74, sole=0.26, toe=0.17, pad=0.075, upper=(0.90, 0.90, 0.89), sole_c=(0.95, 0.95, 0.94), accent=(0.78, 0.78, 0.77), laces=True, perf=True, padcollar=True),
    'shoes06': dict(collar=0.70, sole=0.18, toe=0.15, pad=0.07, upper=(0.17, 0.29, 0.54), sole_c=(0.93, 0.92, 0.88), accent=(0.93, 0.92, 0.88), laces=True, canvas=True, rubbercap=True, stripe=True),
}
want = sys.argv[1:] or list(DESIGNS)

reset()
bv, bvt, bfaces = parse_obj(os.path.join(SRC, 'base.obj'), {'body'})
groups = json.load(open(os.path.join(SRC, 'basemesh_vertex_groups.json')))
J = joints(bv, groups)
nbody = groups['body'][0][1] + 1
# the base body as triangles, for fitting
btris = []
for f in bfaces:
    ids = [i for i, _ in f]
    for k in range(1, len(ids) - 1):
        btris.append((ids[0], ids[k], ids[k + 1]))
bvh = BVHTree.FromPolygons([Vector(p) for p in bv], btris, all_triangles=True)
SOLE_Y = min(p[1] for p in bv[:nbody])
ANKLE = J['l-ankle']
left = [p for p in bv[:nbody] if p[0] > 0.6 and p[1] < ANKLE[1] + 2.4]


def superellipse(cx, a, y0, y1, n, e_top=2.2, e_bot=5.0):
    """A loop of n points round x in [cx-a, cx+a], y in [y0, y1]: flat-bottomed, round-topped."""
    cy, b = (y0 + y1) / 2, (y1 - y0) / 2
    pts = []
    for k in range(n):
        t = 2 * math.pi * k / n
        c, s = math.cos(t), math.sin(t)
        e = e_top if s > 0 else e_bot
        x = cx + a * math.copysign(abs(c) ** (2 / e), c)
        y = cy + b * math.copysign(abs(s) ** (2 / e), s)
        pts.append((x, y))
    return pts


def loft_left(d):
    """The left shoe as a list of rings (x, y, z) heel to toe, plus the boot's shaft rings."""
    pad, sole = d['pad'], d['sole']
    y0 = SOLE_Y - 0.004      # (the sole stands on the ground the foot stands on, and rises round it)
    yb = y0 + sole * 0.55      # (the upper's bottom, inside the sole)
    zs = [p[2] for p in left if p[1] < ANKLE[1] + 0.3]
    z0, z1 = min(zs) - pad, max(p[2] for p in left if p[1] < SOLE_Y + 0.6) + d['toe']
    N = 11
    collar = SOLE_Y + d['collar']
    rings = []
    sole_rings = []
    secs = 12
    # measured per cross section, then smoothed along the foot (a shoe's last is a smooth shape,
    # the toes under it are not)
    M = []
    for i in range(secs + 1):
        u = i / secs
        z = z0 + (z1 - z0) * u
        slab = [p for p in left if abs(p[2] - z) < 0.25 and p[1] < min(collar, ANKLE[1] + 0.4)]
        if len(slab) < 4:
            slab = [p for p in left if abs(p[2] - min(max(z, z0 + 0.3), z1 - d['toe'] - 0.05)) < 0.3 and p[1] < SOLE_Y + 0.8]
        M.append([min(p[0] for p in slab), max(p[0] for p in slab), max(p[1] for p in slab)])
    M = np.array(M)
    for _ in range(4):
        P = np.pad(M, ((2, 2), (0, 0)), mode='edge')
        S = (P[:-4] + 2 * P[1:-3] + 3 * P[2:-2] + 2 * P[3:-1] + P[4:]) / 9
        M = np.maximum(M, S) * 0.5 + S * 0.5      # (smoothed, but never much inside the foot)
    for i in range(secs + 1):
        u = i / secs
        z = z0 + (z1 - z0) * u
        xmin, xmax = M[i, 0] - pad, M[i, 1] + pad
        ytop = min(M[i, 2] + pad, collar)
        # the toe and the heel round off as an ellipse
        tip = max(0.0, (u - 0.72) / 0.28)
        back = max(0.0, (0.12 - u) / 0.12)
        shrink = math.sqrt(max(0.0, 1 - tip ** 2.2)) * (0.62 + 0.38 * math.sqrt(max(0.0, 1 - back ** 2)))
        cx, a = (xmin + xmax) / 2, (xmax - xmin) / 2 * max(shrink, 0.18)
        ytop = yb + (ytop - yb) * (1 - 0.32 * tip ** 1.4) * (1 - 0.1 * back)
        rings.append([(x, y, z) for x, y in superellipse(cx, max(a, 0.04), yb, max(ytop, yb + 0.25), N, e_top=2.4, e_bot=4.0)])
        # the sole: a little wider than the upper all round, flat sided, its own edge
        sa = max(a, 0.04) * 1.06 + 0.02
        sole_rings.append([(cx + sa * math.copysign(abs(math.cos(t)) ** 0.45, math.cos(t)), y0 + (sole + 0.01) * (0.5 + 0.5 * math.copysign(abs(math.sin(t)) ** 0.3, math.sin(t))), z) for t in (2 * math.pi * k / 10 for k in range(10))])
    shaft = []
    if d.get('boot'):
        for j in range(4):
            y = ANKLE[1] + 0.1 + (collar - ANKLE[1] - 0.1) * j / 3
            ring = [p for p in bv[:nbody] if p[0] > 0.6 and abs(p[1] - y) < 0.3]
            cx = sum(p[0] for p in ring) / len(ring); cz = sum(p[2] for p in ring) / len(ring)
            r = max(math.hypot(p[0] - cx, p[2] - cz) for p in ring) + d['pad'] + 0.02 * (j / 3)
            shaft.append([(cx + r * math.cos(2 * math.pi * k / N), y, cz + r * 1.05 * math.sin(2 * math.pi * k / N)) for k in range(N)])
    return rings, shaft, sole_rings, (z0, z1, y0)


def build_mesh(name, rings, shaft, sole_rings):
    """One object for both feet: the loft (closed at the heel and the toe), the shaft, mirrored to the right foot."""
    bm = bmesh.new()

    def tube(rs, cap0, cap1):
        vs = [[bm.verts.new(p) for p in r] for r in rs]
        n = len(rs[0])
        for i in range(len(vs) - 1):
            for k in range(n):
                bm.faces.new((vs[i][k], vs[i][(k + 1) % n], vs[i + 1][(k + 1) % n], vs[i + 1][k]))
        for cap, rv, flip in ((cap0, vs[0], True), (cap1, vs[-1], False)):
            if cap:
                c = bm.verts.new(tuple(sum(v.co[j] for v in rv) / n for j in range(3)))
                for k in range(n):
                    tri = (rv[k], rv[(k + 1) % n], c)
                    bm.faces.new(tri[::-1] if flip else tri)
    tube(rings, True, True)
    if shaft:
        tube(shaft, False, False)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = True
    sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier='sub')
    # the sole is not subdivided (a crisp edge), and joined to the upper
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in sole_rings]
    n = len(vs[0])
    for i in range(len(vs) - 1):
        for k in range(n):
            bm.faces.new((vs[i][k], vs[i][(k + 1) % n], vs[i + 1][(k + 1) % n], vs[i + 1][k]))
    for rv, flip in ((vs[0], True), (vs[-1], False)):
        c = bm.verts.new(tuple(sum(v.co[j] for v in rv) / n for j in range(3)))
        for k in range(n):
            tri = (rv[k], rv[(k + 1) % n], c)
            bm.faces.new(tri[::-1] if flip else tri)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    sm = bpy.data.meshes.new(name + '_sole'); bm.to_mesh(sm); bm.free()
    so = bpy.data.objects.new(name + '_sole', sm)
    bpy.context.scene.collection.objects.link(so)
    for p in sm.polygons: p.use_smooth = True
    for o in bpy.context.scene.objects: o.select_set(False)
    so.select_set(True); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()
    # the right shoe: mirrored in x
    mir = ob.modifiers.new('mir', 'MIRROR'); mir.use_axis[0] = True; mir.use_bisect_axis[0] = False
    bpy.ops.object.modifier_apply(modifier='mir')
    return ob


def unwrap(ob):
    for o in bpy.context.scene.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(55), island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')


def paint(d, p, n, box):
    """The colour of the shoe at p (object space, decimetres) with normal n: sole, seams, laces ..."""
    z0, z1, y0 = box
    x, y, z = p
    ax = abs(x)
    u = (z - z0) / (z1 - z0)
    up = Vector(d['upper']); col = up.copy()
    hs = y - y0
    rough = 0
    # the sole and its edge
    if hs < d['sole']:
        col = Vector(d['sole_c'])
        if d.get('mid') and hs > d['sole'] * 0.45:
            col = Vector(d['accent']) * 0.35 + Vector(d['sole_c']) * 0.65
        if d.get('tread') and n[1] < -0.6:
            col = col * (0.55 if (math.sin(z * 55) > 0.3 or math.sin(ax * 70) > 0.6) else 0.9)
        if d.get('heel') and n[1] < -0.6 and 0.32 < u < 0.42:
            col = col * 0.5
        if abs(hs - d['sole']) < 0.012:
            col = col * 0.6
        return col
    # stitching along the top of the sole
    if abs(hs - d['sole'] - 0.035) < 0.008 and math.sin(z * 90 + ax * 90) > 0:
        col = col * 0.62 + Vector((0.85, 0.8, 0.7)) * 0.38 * (1 if sum(up) > 0.6 else 0.5)
    # a rubber toe cap and side stripe
    if d.get('rubbercap') and u > 0.8 and hs < d['sole'] + 0.25:
        col = Vector(d['sole_c'])
    if d.get('stripe') and abs(hs - d['sole'] - 0.06) < 0.025:
        col = Vector((0.55, 0.12, 0.10))
    # a toe cap seam; a moccasin seam round the top of the toe
    if d.get('cap') and abs(u - 0.78) < 0.012:
        col = col * 0.55
    if d.get('moc') and n[1] > 0.4 and abs(math.hypot((u - 0.8) * 2.6, (ax - 2.2) * 2.2) - 0.42) < 0.03:
        col = col * 0.6
    # laces over the instep
    if d.get('laces') and n[1] > 0.35 and 0.42 < u < 0.74 and abs(ax - 2.19) < 0.22:
        rows = (u - 0.42) / 0.32 * 6
        f = rows - math.floor(rows)
        if abs(ax - 2.19) < 0.16 and f < 0.42:
            col = Vector((0.92, 0.92, 0.9)) if sum(up) < 1.2 and not d.get('boot') else (Vector((0.55, 0.38, 0.2)) if d.get('boot') else Vector((0.98, 0.98, 0.98)))
            if sum(up) > 2.4: col = Vector((0.82, 0.82, 0.82))
        else:
            col = col * 0.82      # the tongue under the laces, in shadow
        if d.get('eyelets') and abs(abs(ax - 2.19) - 0.19) < 0.03 and f > 0.6:
            col = Vector((0.55, 0.5, 0.4))
    if d.get('perf') and u > 0.8 and n[1] > 0.3 and math.sin(z * 120) * math.sin(ax * 120) > 0.6:
        col = col * 0.7
    if d.get('canvas'):
        col = col * (0.92 + 0.08 * (math.sin(z * 260) * math.sin(y * 260)))
    if d.get('padcollar') and hs > d['collar'] - 0.12:
        col = Vector(d['accent'])
    # a little highlight baked on polished leather
    if d.get('shine'):
        col = col * (1 + d['shine'] * max(0.0, n[1]) ** 6)
    return col


def bake_colour(ob, d, box, png):
    """Paints a dense copy with paint() and bakes it onto ob's own UVs."""
    hi = ob.copy(); hi.data = ob.data.copy(); hi.name = ob.name + '_hi'
    bpy.context.scene.collection.objects.link(hi)
    bm = bmesh.new(); bm.from_mesh(hi.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
    bm.to_mesh(hi.data); bm.free()
    me = hi.data
    attr = me.color_attributes.new('paint', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        c = paint(d, v.co, v.normal, box)
        attr.data[v.index].color = (min(c[0], 1), min(c[1], 1), min(c[2], 1), 1)
    m = bpy.data.materials.new('paint'); m.use_nodes = True
    nt = m.node_tree
    for nd in list(nt.nodes): nt.nodes.remove(nd)
    a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'paint'
    em = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(a.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    hi.data.materials.clear(); hi.data.materials.append(m)
    sc = bpy.context.scene
    img = bpy.data.images.new('col_' + ob.name, TEX, TEX, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    tm = bpy.data.materials.new('target'); tm.use_nodes = True
    tn = tm.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = img; tm.node_tree.nodes.active = tn
    ob.data.materials.clear(); ob.data.materials.append(tm)
    for o in sc.objects: o.select_set(False)
    hi.select_set(True); ob.select_set(True); sc.view_layers[0].objects.active = ob
    bk = sc.render.bake
    bk.use_selected_to_active = True; bk.cage_extrusion = 0.03; bk.max_ray_distance = 0.1; bk.margin = 4; bk.use_clear = True
    sc.cycles.samples = 4
    bpy.ops.object.bake(type='EMIT')
    img.filepath_raw = png; img.file_format = 'PNG'; img.save()
    bpy.data.objects.remove(hi)
    return png


def anchors(side):
    """Five vertices along the middle of the sole of one foot, heel to toe (side 1 left, -1 right)."""
    foot = [(i, p) for i, p in enumerate(bv[:nbody]) if p[0] * side > 0.6 and p[1] < SOLE_Y + 0.35]
    zs = [p[2] for _, p in foot]
    za, zb = min(zs), max(zs)
    out = []
    for u in (0.08, 0.32, 0.55, 0.75, 0.93):
        z = za + (zb - za) * u
        near = [(i, p) for i, p in foot if abs(p[2] - z) < 0.2] or foot
        cx = sum(p[0] for _, p in near) / len(near)
        best = min(foot, key=lambda ip: (ip[1][0] - cx) ** 2 + (ip[1][1] - SOLE_Y) ** 2 * 4 + (ip[1][2] - z) ** 2)
        out.append(best[0])
    return out


ANCH = {1: anchors(1), -1: anchors(-1)}


def fit_attrs(ob):
    """Every vertex of ob on base vertices along its foot: between the two anchors (anchors())
    either side of it along the foot, by how far along it is, plus an offset. A shoe so bound
    moves, stretches and bends at the ball with the foot, but keeps its own smooth shape (bound to
    the nearest triangle it took the bumps of each person's toes). The offset is divided by the
    scale the game measures on the base mesh for shoes (x, y, z)."""
    SC = {'x': (12839, 12860, 0.7045), 'z': (11609, 12442, 2.5390), 'y': (12828, 12888, 0.5875)}
    sc = [abs(bv[SC[a][0]][k] - bv[SC[a][1]][k]) / SC[a][2] for k, a in enumerate('xyz')]
    me = ob.data
    refs = me.attributes.new('_REFS', 'FLOAT_VECTOR', 'POINT')
    bary = me.attributes.new('_BARY', 'FLOAT_VECTOR', 'POINT')
    off = me.attributes.new('_OFF', 'FLOAT_VECTOR', 'POINT')
    for v in me.vertices:
        an = ANCH[1 if v.co[0] > 0 else -1]
        zs = [bv[i][2] for i in an]
        z = v.co[2]
        if z <= zs[0]: k, t = 0, 0.0
        elif z >= zs[-1]: k, t = len(an) - 2, 1.0
        else:
            k = max(j for j in range(len(an) - 1) if zs[j] <= z)
            t = (z - zs[k]) / (zs[k + 1] - zs[k])
        t = t * t * (3 - 2 * t)      # (smooth where one span meets the next)
        a, b = an[k], an[k + 1]
        base = Vector(bv[a]) * (1 - t) + Vector(bv[b]) * t
        o = v.co - base
        refs.data[v.index].vector = (a, b, a)
        bary.data[v.index].vector = (1 - t, t, 0.0)
        off.data[v.index].vector = (o[0] / sc[0], o[1] / sc[1], o[2] / sc[2])


made = []
for name in want:
    d = DESIGNS[name]
    rings, shaft, sole_rings, box = loft_left(d)
    ob = build_mesh(name, rings, shaft, sole_rings)
    unwrap(ob)
    col_png = bake_colour(ob, d, box, os.path.join(TMP, f'{name}_col.png'))
    ao_png = bake_ao(ob, TEX, os.path.join(TMP, f'{name}_ao.png'), distance=0.4, samples=32)
    col = read_rgb(col_png)[:, :, :3]; ao = read_grey(ao_png)
    rgb = np.clip(col * (0.45 + 0.55 * ao)[:, :, None], 0, 1)
    img = bpy.data.images.new('tex_' + name, TEX, TEX, alpha=False)
    px = np.ones((TEX, TEX, 4), np.float32); px[:, :, :3] = rgb ** (1 / 2.2)      # (sRGB in the file)
    img.pixels[:] = px.ravel()
    img.filepath_raw = os.path.join(TMP, f'{name}.png'); img.file_format = 'PNG'; img.save()
    # the material the glTF carries: the baked texture
    m = bpy.data.materials.new(name); m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    tn = m.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = img
    m.node_tree.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
    ob.data.materials.clear(); ob.data.materials.append(m)
    # the mid level: about a third of the triangles
    lod = ob.copy(); lod.data = ob.data.copy(); lod.name = name + '_lod1'
    bpy.context.scene.collection.objects.link(lod)
    dec = lod.modifiers.new('dec', 'DECIMATE'); dec.ratio = 0.3
    bpy.context.view_layer.objects.active = lod
    bpy.ops.object.modifier_apply(modifier='dec')
    for o in (ob, lod):
        bpy.context.view_layer.objects.active = o
        o.modifiers.new('tri', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='tri')
        fit_attrs(o)
    made += [ob, lod]
    print(name, 'triangles', len(ob.data.polygons), 'mid', len(lod.data.polygons))

for o in bpy.context.scene.objects: o.select_set(o in made)
out = os.path.join(OUT, 'shoes.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_attributes=True, export_image_format='WEBP', export_image_quality=82,
                          export_texcoords=True, export_normals=True, export_materials='EXPORT', export_yup=False, export_apply=False, export_animations=False,
                          export_skins=False, export_morph=False, export_extras=False)
print('wrote', out, os.path.getsize(out))
# smaller: 16-bit positions, texture coordinates and fitting, byte normals
import subprocess
subprocess.run(['node', os.path.join(HERE, 'quantize_glb.mjs'), out], check=True)
