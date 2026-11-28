# Shading for the far level of people (crowds: everyone past the few nearest at quality Low),
# which is drawn as a 741-polygon body with its clothes painted on in the skin shader. A long-
# sleeved shirt, trousers and running shoes are hung on the base body, folded as in
# outfit_detail.py, and their ambient occlusion and folds are baked into the BODY's texture
# layout: the collar's shadow, the belt line, folds at the elbows and knees, the shoe's sole
# and toe. The game keeps it in the skin textures' alpha channel (unused before) and darkens
# the painted clothes by it, so the far level costs no extra texture fetch for it.
#   /tmp/bpyenv/bin/python web/tools/blender/people/far_detail.py
import os, sys, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np
import outfit_fold as F

reset()
bv, bvt, _ = parse_obj(os.path.join(SRC, 'base.obj'))
body, _ = base_body()
parts = []
for name, folder in (('male_casualsuit01', 'male_casualsuit01'), ('shoes02', 'shoes02')):
    d = os.path.join(SRC, 'pack', 'clothes', folder)
    fc = parse_mhclo(os.path.join(d, f'{name}.mhclo'))
    ov, ovt, of = parse_obj(os.path.join(d, fc['obj']))
    ob, _ = mesh_from_obj(name, fitted_positions(fc, bv), ovt, of)
    parts.append(ob)
# the source the rays meet: the folded clothes (only the cloth's shading is used)
hi = parts[0]
F.fold(hi)
for o in bpy.context.scene.objects: o.select_set(False)
for o in (hi, parts[1]): o.select_set(True)
bpy.context.view_layer.objects.active = hi
bpy.ops.object.join()
png = bake_ao(body, 512, os.path.join(TMP, 'far_ao.png'), distance=0.5, selected_to_active=hi, cage_extrusion=0.45, samples=int(os.environ.get('NH_SAMPLES', '48')))
npng = bake_ao(body, 512, os.path.join(TMP, 'far_nrm.png'), selected_to_active=hi, cage_extrusion=0.45, kind='NORMAL')
ao = read_grey(png)
nz = read_rgb(npng)[:, :, 2] * 2 - 1
fold = np.clip(1 - 2.5 * (1 - nz), 0, 1)
det = (0.3 + 0.7 * ao) ** 0.9 * (0.6 + 0.4 * blur(fold, 1))
det = np.clip(det / max(float(np.percentile(det, 97)), 0.5), 0, 1)
det = np.clip(despeckle(det, 3, 0.1), 0.35, 1)
write_grey(det, os.path.join(TMP, 'detail_far_shade.png'))
print('wrote far shade')
