# Bakes ambient occlusion (how much of the sky each point of a car can see) into one
# number per vertex, with Blender's Cycles renderer, for every level of detail of the
# generated car bodies written by dump_bodies.mjs. The game multiplies the vertex colour
# by it (src/vehicles/carao.js): dark wheel arches, panel gaps, grille openings, the
# underside and the cabin, at no cost while playing.
#
#   python bake_ao.py <in dir of *.bodies.bin> <out dir> [ids|all] [samples]
#
# Writes <out>/<id>.ao : per level of detail the number of pieces (u32), then per piece
# its vertex count (u32) and one byte a vertex (0 black ..
# 255 open sky), then the whole file deflated (zlib). The road is a plane under the car,
# the wheels are cylinders; the glass is left out so that light reaches the cabin.
import bpy, sys, os, json, struct, zlib, math
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, out = args[0], args[1]
ids = args[2] if len(args) > 2 else 'all'
samples = int(args[3]) if len(args) > 3 else 128
os.makedirs(out, exist_ok=True)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); sc.world = w
    w.light_settings.distance = 1.1
    return sc

def mesh_obj(name, verts, faces, normals=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    if normals is not None:
        me.normals_split_custom_set_from_vertices(normals)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob

def ground():
    s = 60.0
    mesh_obj('ground', [(-s, 0, -s), (s, 0, -s), (s, 0, s), (-s, 0, s)], [(0, 3, 2, 1)])

def wheel(x, y, z, r, w, i):
    n = 16
    verts, faces = [], []
    for side in (-0.5, 0.5):
        for k in range(n):
            a = 2 * math.pi * k / n
            verts.append((x + side * w, y + math.sin(a) * r, z + math.cos(a) * r))
    for k in range(n):
        k2 = (k + 1) % n
        faces.append((k, k2, n + k2, n + k))
    faces.append(tuple(range(n)))
    faces.append(tuple(range(2 * n - 1, n - 1, -1)))
    mesh_obj('wheel%d' % i, verts, faces)

def bake_file(path):
    data = open(path, 'rb').read()
    hl = struct.unpack_from('<I', data, 0)[0]
    head = json.loads(data[4:4 + hl])
    off = 4 + hl
    result = bytearray()
    for L in head['lods']:
        sc = reset()
        ground()
        for i, wd in enumerate(L['wheels']):
            wheel(*wd, i)
        objs = []
        for pc in L['pieces']:
            c = pc['count']
            pos = np.frombuffer(data, dtype=np.float32, count=c * 3, offset=off).reshape(-1, 3); off += c * 12
            nor = np.frombuffer(data, dtype=np.float32, count=c * 3, offset=off).reshape(-1, 3); off += c * 12
            flag = np.frombuffer(data, dtype=np.uint8, count=c, offset=off); off += c
            faces = [(3 * t, 3 * t + 1, 3 * t + 2) for t in range(c // 3)]
            ob = mesh_obj(pc['name'], pos.tolist(), faces, nor.tolist())
            ca = ob.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
            ob.data.color_attributes.active_color = ca
            objs.append((ob, c, flag, pos, nor))
        bpy.ops.object.select_all(action='DESELECT')
        for ob, *_ in objs:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = objs[0][0]
        sc.render.bake.target = 'VERTEX_COLORS'
        bpy.ops.object.bake(type='AO')
        result += struct.pack('<I', len(objs))
        for ob, c, flag, pos, nor in objs:
            col = np.zeros(c * 4, dtype=np.float32)
            ob.data.color_attributes['ao'].data.foreach_get('color', col)
            ao = col.reshape(-1, 4)[:, 0]
            # the corners of neighbouring triangles at one point (and facing the same way) are
            # one vertex of the surface: their samples are averaged (less noise, no seams)
            key = np.concatenate([np.round(pos * 500).astype(np.int64), np.round(nor * 3).astype(np.int64)], axis=1)
            _, inv = np.unique(key, axis=0, return_inverse=True)
            inv = inv.reshape(-1)
            sums = np.bincount(inv, weights=ao); cnts = np.bincount(inv)
            ao = (sums / np.maximum(cnts, 1))[inv]
            # lamps and lit faces keep their own colour
            ao = np.where(flag > 0, 1.0, ao)
            result += struct.pack('<I', c)
            # 32 steps are enough (the colour is blended across each triangle) and pack far smaller
            result += np.clip(np.round(np.round(ao * 31) * 255 / 31), 0, 255).astype(np.uint8).tobytes()
    return head['id'], zlib.compress(bytes(result), 9)

files = sorted(f for f in os.listdir(src) if f.endswith('.bodies.bin'))
want = None if ids == 'all' else set(ids.split(','))
for f in files:
    i = f[:-len('.bodies.bin')]
    if want and i not in want:
        continue
    cid, blob = bake_file(os.path.join(src, f))
    open(os.path.join(out, cid + '.ao'), 'wb').write(blob)
    print(cid, len(blob), flush=True)
