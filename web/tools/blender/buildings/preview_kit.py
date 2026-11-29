# A contact sheet of the building kit (Cycles on the processor): every piece at the chosen
# level of detail in a grid, each in front of a piece of wall, lit by a sun.
#   /tmp/bpyenv/bin/python web/tools/blender/buildings/preview_kit.py <kit.glb> <out.png> [lod]
import math
import sys
import bpy

glb, out = sys.argv[-3] if len(sys.argv) > 3 and sys.argv[-1] in ('0', '1') else sys.argv[-2], sys.argv[-2] if sys.argv[-1] in ('0', '1') else sys.argv[-1]
lod = sys.argv[-1] if sys.argv[-1] in ('0', '1') else '0'
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=glb)
objs = sorted([o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name.endswith('.L' + lod)], key=lambda o: o.name)
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH' and o not in objs: bpy.data.objects.remove(o, do_unlink=True)
mat = bpy.data.materials.new('vc'); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes.get('Principled BSDF')
a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
nt.links.new(a.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.7
cols = 8
cell = 7.0
for i, o in enumerate(objs):
    if o.data.color_attributes: a.layer_name = o.data.color_attributes[0].name
    o.data.materials.clear(); o.data.materials.append(mat)
    o.rotation_euler = (0, 0, 0)
    dims = o.dimensions
    s = min(1.0, 5.0 / max(dims.x, dims.y, dims.z, 0.01))
    if max(dims) < 1.5: s = 2.4
    o.scale = (o.scale[0] * s, o.scale[1] * s, o.scale[2] * s)      # (times the node's own scale: the packed files keep their 16-bit positions' scale there)
    x, y = (i % cols) * cell, -(i // cols) * cell
    o.location = (x, 0, y)
    bpy.ops.mesh.primitive_plane_add(size=cell * 0.95, location=(x, 0.02, y + 2.5), rotation=(math.pi / 2, 0, 0))
    bpy.ops.object.text_add(location=(x - 3, -0.5, y - 1.2), rotation=(math.pi / 2, 0, 0))
    t = bpy.context.object; t.data.body = o.name; t.data.size = 0.45
rows = (len(objs) + cols - 1) // cols
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
bpy.context.scene.collection.objects.link(cam)
cam.data.type = 'ORTHO'; cam.data.ortho_scale = cols * cell * 1.02
cam.location = ((cols - 1) * cell / 2 + 10, -60, -(rows - 1) * cell / 2 + 8); cam.rotation_euler = (math.radians(82), 0, math.radians(10))
bpy.context.scene.camera = cam
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.5
sun.rotation_euler = (math.radians(55), math.radians(-25), math.radians(-35)); bpy.context.scene.collection.objects.link(sun)
w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.62, 0.72, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.device = 'CPU'
sc.render.resolution_x = 1800; sc.render.resolution_y = int(1800 * rows / cols * 1.0) + 60
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
