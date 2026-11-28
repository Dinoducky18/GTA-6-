# Pictures of a model file for checking it by eye: renders each level of detail of a .glb
# from the front three-quarter (and the side) with Cycles.
#   python preview.py <file.glb> <out prefix> [size]
import bpy, sys, math
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
path, prefix = args[0], args[1]
size = int(args[2]) if len(args) > 2 else 640
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=path)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False
sc.render.resolution_x = size; sc.render.resolution_y = size * 9 // 16
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.6, 0.68, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (0.7, 0.2, 0.6); sc.collection.objects.link(sun)
objs = [o for o in sc.objects if o.type == 'MESH']
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
for lod in ('LOD0', 'LOD1', 'LOD2'):
    vis = [o for o in objs if o.name.startswith(lod)]
    for o in objs: o.hide_render = o not in vis
    pts = [o.matrix_world @ Vector(c) for o in vis for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))); hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    c = (lo + hi) / 2; r = (hi - lo).length / 2
    for view, (az, el) in {'f34': (-0.75, 0.25), 'side': (math.pi / 2 * 0 + 0.0001 - math.pi / 2, 0.08), 'r34': (math.pi + 0.7, 0.3)}.items():
        d = r * 2.1
        # the nose is at -y in Blender (+z in the game)
        dirv = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        cam.location = c + dirv * d
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = 40
        sc.render.filepath = f'{prefix}_{lod}_{view}.png'
        bpy.ops.render.render(write_still=True)
