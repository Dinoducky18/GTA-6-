# Folds for cloth hung on the base body (used by outfit_detail.py and far_detail.py).
import os, json, math
import bmesh
from mathutils import Vector
from common import parse_obj, joints, SRC

bv, _, _ = parse_obj(os.path.join(SRC, 'base.obj'))
groups = json.load(open(os.path.join(SRC, 'basemesh_vertex_groups.json')))
J = joints(bv, groups)
# where cloth bunches: (joint, radius in decimetres, strength)
BUNCH = [('l-elbow', 1.1, 1.0), ('r-elbow', 1.1, 1.0), ('l-knee', 1.3, 1.0), ('r-knee', 1.3, 1.0), ('l-ankle', 1.0, 1.2), ('r-ankle', 1.0, 1.2),
         ('l-shoulder', 1.2, 0.7), ('r-shoulder', 1.2, 0.7), ('pelvis', 1.6, 0.6), ('l-upper-leg', 1.2, 0.6), ('r-upper-leg', 1.2, 0.6), ('l-hand', 0.8, 0.8), ('r-hand', 0.8, 0.8)]
BUNCH = [(J[n], r, s) for n, r, s in BUNCH if n in J]


def fold_offset(p, n):
    """How far (decimetres) the folded copy of the cloth sits out from the plain one at p."""
    x, y, z = p
    d = 0.0
    for c, r, s in BUNCH:
        dist = math.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2)
        if dist < r * 1.6:
            k = max(0.0, 1 - dist / (r * 1.6)) ** 1.5 * s
            # rings round the limb: bunched folds across it, a little wavy
            d += k * 0.16 * math.sin(y * 30.0 + math.sin(x * 9.0 + z * 7.0) * 1.6)
    # long soft drapes that hang down
    d += 0.02 * math.sin(x * 6.3 + z * 4.1 + math.sin(y * 2.2) * 1.3) * math.sin(y * 1.7 + x * 2.0)
    return d




def fold(ob):
    """Subdivide ob once and push every vertex in or out along its normal by fold_offset."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * fold_offset(v.co, v.normal)
    bm.to_mesh(ob.data); bm.free()
