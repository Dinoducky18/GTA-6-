# Shared helpers for the people generators (run with Blender's Python module, bpy 5.x).
# Everything here is made from the CC0 MakeHuman base mesh that web/tools/fetch_assets.mjs
# downloads to web/assets/src/people/ and from shapes written in these scripts: no other
# model, texture or likeness is used.
import os, sys, math
import bpy, bmesh

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
SRC = os.path.join(WEB, 'assets', 'src', 'people')
OUT = os.path.join(WEB, 'models', 'people')
TMP = os.environ.get('NH_BLENDER_TMP', '/tmp/nh_people_blender')
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = int(os.environ.get('NH_SAMPLES', '48'))
    sc.cycles.use_denoising = False
    world = bpy.data.worlds.new('w'); sc.world = world
    world.use_nodes = True
    return sc


def parse_obj(path, groups=None):
    """Positions, texture coordinates and faces ([(v, vt), ...]) of an OBJ; only the named groups if given."""
    v, vt, faces = [], [], []
    g = ''
    with open(path) as fh:
        for line in fh:
            if line.startswith('v '):
                p = line.split(); v.append((float(p[1]), float(p[2]), float(p[3])))
            elif line.startswith('vt '):
                p = line.split(); vt.append((float(p[1]), float(p[2])))
            elif line.startswith('g '):
                g = line[2:].strip()
            elif line.startswith('f '):
                if groups and g not in groups:
                    continue
                f = []
                for s in line.split()[1:]:
                    a = s.split('/')
                    f.append((int(a[0]) - 1, int(a[1]) - 1 if len(a) > 1 and a[1] else -1))
                faces.append(f)
    return v, vt, faces


def mesh_from_obj(name, v, vt, faces, smooth=True):
    """A Blender object of those faces (unused vertices dropped), with its UVs."""
    used = sorted({i for f in faces for i, _ in f})
    remap = {o: n for n, o in enumerate(used)}
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    verts = [bm.verts.new(v[o]) for o in used]
    bm.verts.ensure_lookup_table()
    uvl = bm.loops.layers.uv.new('UVMap')
    for f in faces:
        try:
            face = bm.faces.new([verts[remap[i]] for i, _ in f])
        except ValueError:
            continue
        for loop, (_, t) in zip(face.loops, f):
            if t >= 0:
                loop[uvl].uv = vt[t]
        face.smooth = smooth
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob, used


def base_body():
    v, vt, faces = parse_obj(os.path.join(SRC, 'base.obj'), {'body'})
    return mesh_from_obj('body', v, vt, faces)


def bake_ao(target, size, out_png, occluders=(), distance=0.6, samples=None, margin=8, selected_to_active=None, cage_extrusion=0.02, kind='AO'):
    """Ambient occlusion of `target` (in its own UVs) into a grey PNG. Other objects in the
    scene occlude. With selected_to_active, the AO of that (detailed) object is baked onto target."""
    sc = bpy.context.scene
    if samples:
        sc.cycles.samples = samples
    img = bpy.data.images.new('bake_' + target.name + kind, size, size, alpha=False, float_buffer=False)
    if kind == 'NORMAL':
        img.colorspace_settings.name = 'Non-Color'
    import numpy as np
    px = np.ones((size * size, 4), np.float32)
    if kind == 'NORMAL':
        px[:, 0] = px[:, 1] = 0.5      # (flat outside the islands)
    img.pixels[:] = px.ravel()      # (outside the islands stays white: no dark bleed)
    mat = bpy.data.materials.new('bake_' + target.name)
    mat.use_nodes = True
    nt = mat.node_tree
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img
    nt.nodes.active = tn
    target.data.materials.clear(); target.data.materials.append(mat)
    sc.world.light_settings.distance = distance
    for o in bpy.context.scene.objects:
        o.select_set(False)
    if selected_to_active:
        selected_to_active.select_set(True)
    target.select_set(True)
    bpy.context.view_layer.objects.active = target
    bk = sc.render.bake
    bk.margin = margin
    bk.use_clear = False
    bk.use_selected_to_active = bool(selected_to_active)
    if selected_to_active:
        bk.cage_extrusion = cage_extrusion
        bk.max_ray_distance = cage_extrusion * 2.5
    bpy.ops.object.bake(type=kind)
    img.filepath_raw = out_png
    img.file_format = 'PNG'
    img.save()
    return out_png


def parse_mhclo(path):
    """A MakeHuman fitted mesh (.mhclo / .proxy): every vertex on three base vertices plus an offset."""
    refs, w, off, scale, obj, dels = [], [], [], {}, None, []
    mode = ''
    with open(path) as fh:
        for raw in fh:
            line = raw.strip()
            if not line or line[0] == '#':
                continue
            p = line.split()
            if p[0][0].isalpha() or p[0][0] == '_':
                if p[0] == 'verts': mode = 'verts'
                elif p[0] == 'delete_verts': mode = 'del'
                elif p[0] in ('x_scale', 'y_scale', 'z_scale'): scale[p[0][0]] = (int(p[1]), int(p[2]), float(p[3]))
                elif p[0] == 'obj_file': obj = p[1]
                continue
            if mode == 'verts':
                if len(p) >= 9:
                    refs.append((int(p[0]), int(p[1]), int(p[2]))); w.append((float(p[3]), float(p[4]), float(p[5]))); off.append((float(p[6]), float(p[7]), float(p[8])))
                else:
                    refs.append((int(p[0]),) * 3); w.append((1.0, 0.0, 0.0)); off.append((0.0, 0.0, 0.0))
    return {'refs': refs, 'w': w, 'off': off, 'scale': scale, 'obj': obj}


def fitted_positions(fc, base_v):
    """Where a fitted mesh's vertices are on the unshaped base mesh (the same sum the game does)."""
    sc = []
    for k, a in enumerate('xyz'):
        s = fc['scale'].get(a)
        sc.append(abs(base_v[s[0]][k] - base_v[s[1]][k]) / s[2] if s else 1.0)
    out = []
    for (a, b, c), (wa, wb, wc), o in zip(fc['refs'], fc['w'], fc['off']):
        out.append(tuple(wa * base_v[a][k] + wb * base_v[b][k] + wc * base_v[c][k] + o[k] * sc[k] for k in range(3)))
    return out


def joints(base_v, groups):
    """Centres of the base mesh's joint markers (eight vertices each), by name without 'joint-'."""
    out = {}
    for k, v in groups.items():
        if k.startswith('joint-'):
            s = v[0][0]
            out[k[6:]] = tuple(sum(base_v[i][c] for i in range(s, s + 8)) / 8 for c in range(3))
    return out


def uv_seams(ob, size):
    """A float mask (size x size, numpy) that is 1 on the borders of the UV islands of `ob`
    (where pieces of cloth are sewn together) and dashed 3 pixels inside them (the stitches)."""
    import numpy as np
    me = ob.data
    uv = me.uv_layers.active.data
    edge_count = {}
    for poly in me.polygons:
        n = poly.loop_total
        for k in range(n):
            l0 = poly.loop_start + k; l1 = poly.loop_start + (k + 1) % n
            a = tuple(round(x, 5) for x in uv[l0].uv); b = tuple(round(x, 5) for x in uv[l1].uv)
            key = (a, b) if a < b else (b, a)
            edge_count[key] = edge_count.get(key, 0) + 1
    seam = np.zeros((size, size), np.float32)
    stitch = np.zeros((size, size), np.float32)
    for (a, b), c in edge_count.items():
        if c != 1:
            continue
        ax, ay = a[0] * size, a[1] * size; bx, by = b[0] * size, b[1] * size
        L = max(1.0, ((bx - ax) ** 2 + (by - ay) ** 2) ** 0.5)
        n = int(L * 2) + 1
        t = np.linspace(0, 1, n)
        xs = ax + (bx - ax) * t; ys = ay + (by - ay) * t
        xi = np.clip(xs.astype(int), 0, size - 1); yi = np.clip(ys.astype(int), 0, size - 1)
        seam[yi, xi] = 1
        # stitches: dashes along the edge, a little to each side (one side is inside the island)
        nx, ny = -(by - ay) / L, (bx - ax) / L
        dash = ((t * L / 3.0).astype(int) % 2) == 0
        for s in (3.0, -3.0):
            xj = np.clip((xs + nx * s).astype(int), 0, size - 1); yj = np.clip((ys + ny * s).astype(int), 0, size - 1)
            stitch[yj[dash], xj[dash]] = 1
    return seam, stitch


def despeckle(a, r=4, k=0.1):
    """Lifts small dark specks (a ray that missed the folded copy) to near their surroundings."""
    import numpy as np
    return np.maximum(a, blur(a, r) - k)


def blur(a, r=1):
    import numpy as np
    out = a.copy()
    for _ in range(r):
        p = np.pad(out, 1, mode='edge')
        out = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:] + 2 * p[1:-1, 1:-1]) / 6
    return out


def read_rgb(png):
    import numpy as np
    img = bpy.data.images.load(png)
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    px = np.array(img.pixels[:], np.float32).reshape(h, w, img.channels)
    bpy.data.images.remove(img)
    return px


def read_grey(png):
    import numpy as np
    img = bpy.data.images.load(png)
    w, h = img.size
    px = np.array(img.pixels[:], np.float32).reshape(h, w, img.channels)
    bpy.data.images.remove(img)
    return px[:, :, 0]


def write_grey(arr, path, quality=88):
    """A grey array (0..1, rows bottom-up as Blender keeps them) to a JPEG or PNG by extension."""
    import numpy as np
    h, w = arr.shape
    img = bpy.data.images.new('out', w, h, alpha=False)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[:, :, 0] = rgba[:, :, 1] = rgba[:, :, 2] = np.clip(arr, 0, 1)
    img.pixels[:] = rgba.ravel()
    img.filepath_raw = path
    img.file_format = 'JPEG' if path.endswith('.jpg') else 'PNG'
    sc = bpy.context.scene
    sc.render.image_settings.quality = quality
    img.save_render(path, scene=sc) if path.endswith('.jpg') else img.save()
    bpy.data.images.remove(img)
