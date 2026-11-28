# Folds, contact shadows and seams for every outfit of the people pack, baked in each
# outfit's own texture layout. For each outfit: the cloth is hung on the base body as the game
# hangs it (the body itself is left out: it only made shadows where the cloth lies close); a copy is subdivided and pushed in and out by folds (bunched at the elbows, the
# backs of the knees, the waist, the armpits and over the shoes, long soft drapes elsewhere);
# the ambient occlusion of that folded copy is baked onto the
# plain cloth; the borders of the texture's pieces (where cloth is sewn) get a seam line and
# a row of stitches. The result is one grey picture per outfit that the game multiplies into
# the outfit's texture once while loading (web/src/game/peoplemodels.js): the folds keep
# through any dye (the tint follows the texture's brightness) and cost nothing per frame.
#   /tmp/bpyenv/bin/python web/tools/blender/people/outfit_detail.py [outfit ...]
import os, sys, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np
from mathutils import Vector

OUTFITS = ['male_casualsuit01', 'male_casualsuit02', 'male_casualsuit03', 'male_casualsuit04', 'male_casualsuit05', 'male_casualsuit06', 'male_elegantsuit01', 'male_worksuit01',
           'female_casualsuit01', 'female_casualsuit02', 'female_elegantsuit01', 'female_sportsuit01']
SIZE = 512
want = sys.argv[1:] or OUTFITS
bv, bvt, _ = parse_obj(os.path.join(SRC, 'base.obj'))
import outfit_fold as F


for name in want:
    reset()
    folder = os.path.join(SRC, 'pack', 'clothes', name)
    fc = parse_mhclo(os.path.join(folder, f'{name}.mhclo'))
    ov, ovt, ofaces = parse_obj(os.path.join(folder, fc['obj']))
    pos = fitted_positions(fc, bv)
    cloth, _ = mesh_from_obj('cloth', pos, ovt, ofaces)
    hi = cloth.copy(); hi.data = cloth.data.copy(); hi.name = 'folded'
    bpy.context.scene.collection.objects.link(hi)
    F.fold(hi)
    png = bake_ao(cloth, SIZE, os.path.join(TMP, f'{name}_ao.png'), distance=0.5, selected_to_active=hi, cage_extrusion=0.12, samples=int(os.environ.get('NH_SAMPLES', '40')))
    ao = read_grey(png)
    npng = bake_ao(cloth, SIZE, os.path.join(TMP, f'{name}_nrm.png'), selected_to_active=hi, cage_extrusion=0.12, kind='NORMAL')
    nz = read_rgb(npng)[:, :, 2] * 2 - 1
    fold = np.clip(1 - 3.5 * (1 - nz), 0, 1)      # both sides of a fold turn from the light: darker
    seam, stitch = uv_seams(cloth, SIZE)
    seam = blur(seam, 1); stitch = blur(stitch, 1)
    # the picture: occlusion softened (a dyed shirt must not turn grey), seams a shade darker
    det = (0.55 + 0.45 * ao) * (0.75 + 0.25 * blur(fold, 1))
    det *= 1 - 0.22 * np.clip(seam * 2.2, 0, 1)
    det *= 1 - 0.14 * np.clip(stitch * 2.0, 0, 1)
    det = np.clip(det / max(float(det.max()), 0.5), 0, 1)
    det = np.clip(despeckle(det, 4, 0.06), 0.62, 1)
    out = os.path.join(TMP, f'detail_outfit_{name}.png')
    write_grey(det, out)
    print('wrote', out, os.path.getsize(out))
