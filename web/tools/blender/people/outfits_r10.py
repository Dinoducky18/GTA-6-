# Round 10 outfits: eleven original garments cut from the CC0 MakeHuman base mesh's own surface
# (beachwear, swimwear, tourist, hi-vis worker, police, paramedic, street, tracksuit, nightlife),
# with hems, folds, a duty belt and pockets made by moving the surface out, their print and
# fabric painted from maps baked in Blender (where on the body each texel is) and their shading
# baked with Cycles (ambient occlusion against the body). Written to web/models/people/outfits_r10.glb,
# read by src/game/peoplemodels.js addOutfits(): every vertex hangs on base-mesh vertices like the
# pack's own clothes, so a garment follows every body shape, every pose and the skinning as they do.
#
#   /tmp/bpyenv/bin/python web/tools/blender/people/outfits_r10.py [ids]      (needs pillow in that venv)
#
# The near level (_lod0) is the body's own topology under the cloth (each vertex on one base vertex
# plus an offset); the mid level (_lod1) is Blender's decimation of it, fitted back to the base mesh
# by the nearest point on its triangles (three base vertices, their weights and an offset).
import os, sys, json, math, struct, io
import numpy as np
import bpy, bmesh
from mathutils.bvhtree import BVHTree
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import reset, SRC, OUT, TMP, uv_seams, blur, read_rgb, read_grey

SIZE = int(os.environ.get('NH_OUTFIT_SIZE', '1024'))
AO_SIZE = 512

# ------------------------------------------------------------------ the base mesh
def load_base():
    v, vt, faces, groups = [], [], [], {}
    g = ''
    with open(os.path.join(SRC, 'base.obj')) as fh:
        for line in fh:
            if line.startswith('v '):
                p = line.split(); v.append((float(p[1]), float(p[2]), float(p[3])))
            elif line.startswith('vt '):
                p = line.split(); vt.append((float(p[1]), float(p[2])))
            elif line.startswith('g '):
                g = line[2:].strip()
            elif line.startswith('f '):
                f = [(int(a.split('/')[0]) - 1, int(a.split('/')[1]) - 1) for a in line.split()[1:]]
                if g == 'body':
                    faces.append(f)
                elif g.startswith('joint-'):
                    groups.setdefault(g[6:], set()).update(i for i, _ in f)
    V = np.array(v, np.float64)
    J = {k: V[sorted(s)[:8]].mean(0) for k, s in groups.items()}
    return V, np.array(vt, np.float64), faces, J


V, VT, FACES, J = load_base()
NB = 1 + max(i for f in FACES for i, _ in f)
W = json.load(open(os.path.join(SRC, 'weights.game_engine.json')))['weights']
def wsum(pattern):
    import re
    out = np.zeros(NB)
    for b, lst in W.items():
        if re.match(pattern, b):
            for vi, w in lst:
                if vi < NB: out[vi] += w
    return out
wa = wsum(r'^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)'); wl = wsum(r'^(thigh|calf|foot|ball)')
whand = wsum(r'^(hand|thumb|index|middle|ring|pinky)'); wfoot = wsum(r'^(foot|ball)'); whead = wsum(r'^head$'); wneck = wsum(r'^neck')
sst = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
def along(a, b):
    d = b - a
    return np.clip(((V[:NB] - a) @ d) / (d @ d), 0, 1)
side = np.where(V[:NB, 0] >= 0, 1, -1)
ARM = np.where(side > 0, along(J['l-shoulder'], J['l-hand']), along(J['r-shoulder'], J['r-hand']))
LEG = np.where(side > 0, along(J['l-upper-leg'], J['l-ankle']), along(J['r-upper-leg'], J['r-ankle'])) * 0.93
ARM = np.where(whand > 0.5, 1, np.maximum(np.where(wa > 0.5, 0.02, 0), ARM) * sst(0.2, 0.6, wa))
LEG = np.where(wfoot > 0.5, 1, np.maximum(np.where(wl > 0.5, 0.02, 0), LEG) * sst(0.2, 0.6, wl))
crotch = min(J['l-upper-leg'][1], J['r-upper-leg'][1]) - 0.55
TORSO = np.clip((V[:NB, 1] - crotch) / (J['spine-1'][1] - crotch), 0, 1)
HEADN = whead + wneck
# vertex normals (area weighted over the quads)
N = np.zeros((NB, 3))
for f in FACES:
    ids = [i for i, _ in f]
    p = V[ids]
    n = np.cross(p[2] - p[0], p[3 % len(ids)] - p[1]) if len(ids) == 4 else np.cross(p[1] - p[0], p[2] - p[0])
    N[ids] += n
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
# neighbours (for borders and smoothing)
NEI = [set() for _ in range(NB)]
for f in FACES:
    ids = [i for i, _ in f]
    for k in range(len(ids)):
        NEI[ids[k]].add(ids[(k + 1) % len(ids)]); NEI[ids[(k + 1) % len(ids)]].add(ids[k])
SHOULDER_Y = J['l-shoulder'][1]

# ------------------------------------------------------------------ the garments
# top: sleeve (share of the arm covered; 0 none), hem (torso share where it ends), thick (dm), loose
# (extra away from the body, growing down the garment); bottom: waist (torso share), leg (share of
# the leg), thick, flare (extra at the hem). band: a strip of the torso [lo, hi] for a bikini top.
G = {
    'r10_beach_m':   dict(label='tank top and board shorts', top=dict(sleeve=0, hem=0.30, thick=0.05), bottom=dict(waist=0.36, leg=0.42, thick=0.07, flare=0.14), paint='beach_m', sleeve=0.12, legc=0.42),
    'r10_swim_m':    dict(label='swim trunks', bottom=dict(waist=0.30, leg=0.2, thick=0.04, flare=0.04), paint='swim_m', sleeve=0, legc=0.2, bare=True),
    'r10_bikini_f':  dict(label='one-piece swimsuit', top=dict(sleeve=0, hem=0.2, thick=0.02), bottom=dict(waist=0.3, leg=0.035, thick=0.02, flare=0.0), paint='bikini', sleeve=0, legc=0.04),
    'r10_tourist':   dict(label='printed shirt and cargo shorts', top=dict(sleeve=0.33, hem=0.24, thick=0.1, loose=0.08), bottom=dict(waist=0.36, leg=0.5, thick=0.09, flare=0.1, pockets=True), paint='tourist', sleeve=0.33, legc=0.5),
    'r10_hivis':     dict(label='hi-vis tee and work trousers', top=dict(sleeve=0.32, hem=0.3, thick=0.07, loose=0.03), bottom=dict(waist=0.36, leg=0.97, thick=0.09, flare=0.05, pockets=True, folds=0.02), paint='hivis', sleeve=0.32, legc=0.97),
    'r10_police':    dict(label='police uniform', top=dict(sleeve=0.34, hem=0.33, thick=0.06), bottom=dict(waist=0.4, leg=0.97, thick=0.07, flare=0.03, belt=True), paint='police', sleeve=0.34, legc=0.97),
    'r10_paramedic': dict(label='paramedic polo and cargo trousers', top=dict(sleeve=0.3, hem=0.31, thick=0.06), bottom=dict(waist=0.38, leg=0.97, thick=0.08, flare=0.04, pockets=True, belt=True), paint='paramedic', sleeve=0.3, legc=0.97),
    'r10_street':    dict(label='oversized tee and baggy jeans', top=dict(sleeve=0.45, hem=0.17, thick=0.14, loose=0.12), bottom=dict(waist=0.3, leg=0.99, thick=0.15, flare=0.12, folds=0.05), paint='street', sleeve=0.45, legc=0.99),
    'r10_track':     dict(label='tracksuit', top=dict(sleeve=0.97, hem=0.28, thick=0.09, loose=0.04), bottom=dict(waist=0.36, leg=0.99, thick=0.1, flare=0.03, folds=0.03), paint='track', sleeve=0.97, legc=0.99),
    'r10_club_f':    dict(label='sequin top and leather shorts', top=dict(sleeve=0, hem=0.42, thick=0.03), bottom=dict(waist=0.38, leg=0.14, thick=0.03, flare=0.0), paint='club_f', sleeve=0.1, legc=0.14),
    'r10_club_m':    dict(label='patterned shirt and slim trousers', top=dict(sleeve=0.3, hem=0.3, thick=0.06, loose=0.02), bottom=dict(waist=0.36, leg=0.97, thick=0.06, flare=0.02), paint='club_m', sleeve=0.3, legc=0.97),
}


def coverage(spec):
    top = np.zeros(NB, bool); bot = np.zeros(NB, bool)
    body = (whand < 0.3) & (wfoot < 0.3) & (HEADN < 0.3)
    if 'top' in spec:
        t = spec['top']
        arms = (wa > 0.35)
        on_arm = arms & (ARM <= t['sleeve']) if t['sleeve'] > 0 else np.zeros(NB, bool)
        # the trunk up over the shoulders to a round neckline (a hole round the neck, not a cut at one height)
        nk = J['neck']
        neckhole = (V[:NB, 1] > nk[1] - 0.55) & (np.hypot(V[:NB, 0] / 1.15, (V[:NB, 2] - nk[2]) * 1.0) < 0.95)
        trunk = (~arms | ((wa < 0.7) & (ARM < 0.12) & (t['sleeve'] > 0))) & (TORSO >= t['hem']) & (HEADN < 0.45) & ~neckhole & (LEG < 0.05)
        if t['sleeve'] == 0:
            trunk &= ~((np.abs(V[:NB, 0]) > abs(J['l-shoulder'][0]) * 0.72) & (V[:NB, 1] > SHOULDER_Y - 0.9))      # (a tank top's armholes)
        top = body & (on_arm | trunk)
    if 'band' in spec:
        lo, hi = spec['band']
        top = body & (wa < 0.25) & (TORSO >= lo) & (TORSO <= hi)
    if 'bottom' in spec:
        b = spec['bottom']
        bot = body & (TORSO <= b['waist']) & ((LEG <= b['leg']) | (wl < 0.3)) & (wa < 0.3)
    return top, bot


def border_rings(cov):
    """Distance in rings from the edge of the covered set (1 on the edge, 2 next, ...)."""
    ring = np.zeros(NB, int)
    edge = [v for v in np.nonzero(cov)[0] if any(not cov[n] for n in NEI[v])]
    for v in edge: ring[v] = 1
    front = edge
    for r in (2, 3):
        nxt = []
        for v in front:
            for n in NEI[v]:
                if cov[n] and ring[n] == 0: ring[n] = r; nxt.append(n)
        front = nxt
    return ring


def build(name, spec):
    top, bot = coverage(spec)
    cov = top | bot
    ring = border_rings(cov)
    thick = np.zeros(NB)
    x, y, z = V[:NB, 0], V[:NB, 1], V[:NB, 2]
    if bot.any():
        b = spec['bottom']
        down = np.clip(LEG / max(b['leg'], 0.05), 0, 1)
        t = b['thick'] + b.get('flare', 0) * down ** 2
        t = t + b.get('folds', 0) * (0.5 + 0.5 * np.sin(LEG * 60 + np.arctan2(z, x - side * 0.9) * 3)) * sst(0.6, 1.0, LEG)
        if b.get('pockets'):
            # cargo pockets on the outside of the thighs, a hip pocket each side
            thigh = (LEG > 0.32) & (LEG < 0.5) & (np.abs(x) > 0.55) & (np.abs(z - 0.1) < 0.6)
            t = t + np.where(thigh, 0.07, 0)
        if b.get('belt'):
            waist = (TORSO > b['waist'] - 0.07) & (TORSO <= b['waist'])
            t = t + np.where(waist, 0.08, 0)
        thick = np.where(bot, t, thick)
    if top.any() and 'top' in spec:
        tt = spec['top']
        loose = tt.get('loose', 0) * (1 - np.clip((TORSO - tt['hem']) / 0.5, 0, 1)) * (1 - sst(0.0, 0.3, wa))
        t = tt['thick'] + loose + 0.012 * np.sin(ARM * 40) * (wa > 0.4)
        thick = np.where(top, np.maximum(thick, t), thick)      # (the top over the trousers' waist)
    if 'band' in spec:
        thick = np.where(top, 0.03, thick)
    thick = thick + np.where(ring == 1, 0.025, np.where(ring == 2, 0.012, 0))       # hems
    # (smooth the offsets once along the surface so pockets and belts have soft edges)
    sm = thick.copy()
    for v in np.nonzero(cov)[0]:
        ns = [n for n in NEI[v] if cov[n]]
        if ns: sm[v] = 0.5 * thick[v] + 0.5 * np.mean(thick[ns])
    thick = sm
    # faces whose corners are all covered
    faces = [f for f in FACES if all(cov[i] for i, _ in f)]
    # hidden base vertices: what the cloth covers less its two outer rings (no gap at the hems)
    hid = np.nonzero(cov & (ring == 0) | cov & (ring == 3))[0]
    hid = sorted(int(i) for i in hid)
    dl = []
    for i in hid:
        if dl and dl[-1] == i - 1: dl[-1] = i
        else: dl += [i, i]
    return dict(top=top, bot=bot, cov=cov, thick=thick, faces=faces, dl=dl)


# ------------------------------------------------------------------ Blender objects
def garment_object(name, g):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    used = sorted({i for f in g['faces'] for i, _ in f})
    remap = {o: n for n, o in enumerate(used)}
    vs = [bm.verts.new(tuple(V[o] + N[o] * g['thick'][o])) for o in used]
    uvl = bm.loops.layers.uv.new('UVMap')
    for f in g['faces']:
        try: face = bm.faces.new([vs[remap[i]] for i, _ in f])
        except ValueError: continue
        for loop, (_, t) in zip(face.loops, f): loop[uvl].uv = tuple(VT[t])
        face.smooth = True
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    # body-position maps as colour attributes for the emission bakes
    lo, hi = V[:NB].min(0), V[:NB].max(0)
    for an, vals in (('POS', (V[:NB] - lo) / (hi - lo)), ('LIMB', np.stack([ARM, LEG, TORSO], 1))):
        ca = me.color_attributes.new(an, 'FLOAT_COLOR', 'POINT')
        for k, o in enumerate(used): ca.data[k].color = (vals[o][0], vals[o][1], vals[o][2], 1.0)
    return ob, used, (lo, hi)


def body_object():
    me = bpy.data.meshes.new('body')
    bm = bmesh.new()
    vs = [bm.verts.new(tuple(V[i])) for i in range(NB)]
    for f in FACES:
        try: face = bm.faces.new([vs[i] for i, _ in f]); face.smooth = True
        except ValueError: pass
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('body', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def bake(ob, kind, size, attr=None, distance=0.5, samples=24):
    sc = bpy.context.scene
    sc.cycles.samples = samples if kind == 'AO' else 1
    img = bpy.data.images.new(f'{ob.name}_{kind}_{attr}', size, size, alpha=False, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    px = np.ones((size * size, 4), np.float32); img.pixels[:] = px.ravel()
    mat = bpy.data.materials.new(f'm_{ob.name}_{attr}'); mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        if n.type != 'OUTPUT_MATERIAL': nt.nodes.remove(n)
    out = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
    if kind == 'EMIT':
        at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = attr
        em = nt.nodes.new('ShaderNodeEmission')
        nt.links.new(at.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    else:
        bs = nt.nodes.new('ShaderNodeBsdfDiffuse'); nt.links.new(bs.outputs['BSDF'], out.inputs['Surface'])
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img; nt.nodes.active = tn
    ob.data.materials.clear(); ob.data.materials.append(mat)
    sc.world.light_settings.distance = distance
    for o in sc.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    sc.render.bake.margin = 6; sc.render.bake.use_clear = False; sc.render.bake.use_selected_to_active = False
    bpy.ops.object.bake(type=kind)
    a = np.array(img.pixels[:], np.float32).reshape(size, size, 4)[:, :, :3]
    bpy.data.images.remove(img)
    return a


# ------------------------------------------------------------------ painting
rng = np.random.default_rng(7)
def up(a, n):            # nearest-neighbour upscale of a map to n x n
    k = n // a.shape[0]
    return np.repeat(np.repeat(a, k, 0), k, 1) if k > 1 else a
def fabric(n, scale=1.0, amt=0.06):
    yy, xx = np.mgrid[0:n, 0:n]
    weave = (np.sin(xx * 2.2 * scale) * np.sin(yy * 2.2 * scale)) * 0.5 + 0.5
    noise = blur(rng.random((n, n)).astype(np.float32), 2)
    return 1 - amt + amt * (0.6 * weave + 0.8 * (noise - 0.5) + 0.4)
def twill(n):
    yy, xx = np.mgrid[0:n, 0:n]
    return 0.88 + 0.12 * (((xx + yy) // 2) % 3 == 0) + 0.05 * (blur(rng.random((n, n)).astype(np.float32), 1) - 0.5)
def blobs(pos, count, r, seed):
    """A print of round shapes placed on the body itself (so it continues across seams): centres are
    picked among the texels the cloth covers, distances are in the body's own units (dm)."""
    g = np.random.default_rng(seed)
    P = pos * EXT
    valid = np.nonzero(VALID.ravel())[0]
    out = np.zeros(pos.shape[:2], np.float32)
    if not len(valid): return out
    for c in P.reshape(-1, 3)[g.choice(valid, count)]:
        rr = r * (0.6 + 0.8 * g.random())
        lo = np.abs(P - c).max(-1) < rr      # (only the texels near it)
        d = np.sqrt(((P[lo] - c) ** 2).sum(-1))
        out[lo] = np.maximum(out[lo], np.clip(1 - d / rr, 0, 1))
    return out
def col(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255
def mix(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]


def paint(kind, pos, limb, n):
    """pos: body position 0..1 (x across, y up, z front) per texel; limb: arm, leg, torso shares."""
    X, Y, Z = pos[..., 0], pos[..., 1], pos[..., 2]
    arm, leg, tor = limb[..., 0], limb[..., 1], limb[..., 2]
    xc = X - 0.5
    is_bot = (leg > 0.02) | (tor < 0.36)
    is_top = ~is_bot
    fab = fabric(n)
    front = Z > 0.55
    img = np.ones((n, n, 3), np.float32) * 0.8
    def band(v, lo, hi, soft=0.004): return np.clip((v - lo) / soft, 0, 1) * np.clip((hi - v) / soft, 0, 1)
    if kind == 'beach_m':
        shirt = col(0xe8e4dc); shorts = col(0x1f6aa0)
        flowers = blobs(pos, 280, 0.2, 3)
        sh = mix(np.broadcast_to(shorts, img.shape), col(0xf2b23a), (flowers > 0.25) * 1.0)
        sh = mix(sh, col(0x2a8a50), ((flowers > 0.05) & (flowers < 0.25)) * 0.7)
        img = np.where(is_bot[..., None], sh, shirt * fab[..., None])
        img = mix(img, col(0x1a3a6a), band(Y, 0.66, 0.68) * is_top)          # a chest stripe
    elif kind == 'swim_m':
        img = np.broadcast_to(col(0x16324e), img.shape).copy()
        img = mix(img, col(0xe8e8e2), band(np.abs(xc), 0.105, 0.115, 0.002) * (leg > 0.02))      # side piping
    elif kind == 'bikini':
        dots = blobs(pos, 400, 0.07, 5)
        img = mix(np.broadcast_to(col(0xc83a5a), img.shape), col(0xf4e8e0), (dots > 0.3) * 1.0)
    elif kind == 'tourist':
        base = col(0x2aa6b8)
        flowers = blobs(pos, 700, 0.2, 11); leaves = blobs(pos, 600, 0.3, 12)
        sh = mix(np.broadcast_to(base, img.shape), col(0x2d7a3a), (leaves > 0.2) * 1.0)
        sh = mix(sh, col(0xf4f0e0), (flowers > 0.35) * 1.0); sh = mix(sh, col(0xf06a3a), (flowers > 0.65) * 1.0)
        shorts = col(0xb8a27a) * twill(n)[..., None]
        img = np.where(is_bot[..., None], shorts, sh)
        img = mix(img, col(0xf4f4ee), (band(np.abs(xc), 0.0, 0.006, 0.002) * front * is_top) * 1.0)      # the placket
    elif kind == 'hivis':
        tee = col(0xd8e020); trou = col(0x3a3e46)
        img = np.where(is_bot[..., None], trou * twill(n)[..., None], tee * fab[..., None])
        refl = (band(Y, 0.6, 0.62) + band(Y, 0.53, 0.55)) * is_top
        img = mix(img, col(0xc8ccd0), np.clip(refl, 0, 1))
        img = mix(img, col(0xc8ccd0), band(leg, 0.62, 0.66) * is_bot)                 # bands round the shins
        img = mix(img, col(0x24262c), band(leg, 0.42, 0.5) * front * is_bot * 0.8)    # knee pads
    elif kind == 'police':
        shirt = col(0x2a3c64); trou = col(0x1a2238)
        img = np.where(is_bot[..., None], trou * twill(n)[..., None], shirt * fab[..., None])
        img = mix(img, col(0xd8b84a), (np.sqrt(((X - 0.58) / 0.6) ** 2 + (Y - 0.71) ** 2) < 0.012) * front * is_top * 1.0)     # badge
        img = mix(img, col(0xe8e4d8), band(X, 0.405, 0.455, 0.002) * band(Y, 0.705, 0.712, 0.002) * front * is_top)         # name bar
        patch = (arm > 0.06) & (arm < 0.14) & is_top
        img = mix(img, col(0xc8a640), patch * 1.0); img = mix(img, col(0x1a2238), patch * (blobs(pos, 60, 0.05, 9) > 0.1))
        img = mix(img, col(0xc8a640), band(np.abs(xc), 0.105, 0.112, 0.002) * (leg > 0.05))      # trouser stripe
        img = mix(img, col(0x101012), band(tor, 0.335, 0.4) * 1.0)                           # duty belt
        img = mix(img, col(0x8a8a90), band(tor, 0.36, 0.375) * band(np.abs(xc), 0.0, 0.02) * front)   # buckle
    elif kind == 'paramedic':
        polo = col(0x1f4a7a); trou = col(0x22283a)
        img = np.where(is_bot[..., None], trou * twill(n)[..., None], polo * fab[..., None])
        img = mix(img, col(0xe0e4e8), band(arm, 0.2, 0.24) * is_top)
        img = mix(img, col(0xd8dce0), band(leg, 0.6, 0.64) * is_bot)
        cross = (band(X, 0.575, 0.585, 0.002) * band(Y, 0.69, 0.73, 0.002) + band(X, 0.56, 0.6, 0.002) * band(Y, 0.705, 0.715, 0.002))
        img = mix(img, col(0xd8282a), np.clip(cross, 0, 1) * front * is_top)
        img = mix(img, col(0xeaeaea), band(Y, 0.64, 0.655) * (~front) * is_top)          # back panel
        img = mix(img, col(0x101012), band(tor, 0.32, 0.38) * 1.0)
    elif kind == 'street':
        tee = col(0xeeeeea); jeans = col(0x3a5a8a)
        fade = blur(rng.random((n, n)).astype(np.float32), 6)
        den = jeans * twill(n)[..., None] * (0.9 + 0.25 * (fade[..., None] - 0.5)) * (1 + 0.25 * band(leg, 0.35, 0.5, 0.05)[..., None])
        img = np.where(is_bot[..., None], den, tee * fab[..., None])
        logo = (np.sqrt((xc / 0.7) ** 2 + (Y - 0.68) ** 2) < 0.035) * front * is_top
        img = mix(img, col(0xd8382a), logo * 1.0); img = mix(img, col(0x101012), logo * (np.sqrt((xc / 0.7) ** 2 + (Y - 0.68) ** 2) < 0.02))
    elif kind == 'track':
        img = np.broadcast_to(col(0x1a1a20), img.shape) * fab[..., None]
        stripe = (band(np.abs(xc), 0.1, 0.108, 0.002) + band(np.abs(xc), 0.112, 0.12, 0.002)) * (leg > 0.03)
        stripe += (band(Z, 0.47, 0.5, 0.004)) * (arm > 0.05)
        img = mix(img, col(0xf0f0f0), np.clip(stripe, 0, 1))
        img = mix(img, col(0x8a8a90), band(np.abs(xc), 0.0, 0.004, 0.002) * front * is_top)        # zip
    elif kind == 'club_f':
        sq = (blobs(pos, 2500, 0.06, 21) > 0.2)
        top = mix(np.broadcast_to(col(0xb8b8c8), img.shape), col(0xf4f4ff), sq * 1.0)
        img = np.where(is_bot[..., None], np.broadcast_to(col(0x141416), img.shape) * (0.9 + 0.2 * fabric(n, 0.3, 0.3)[..., None]), top)
    elif kind == 'club_m':
        pat = (np.sin(X * 300 + Y * 120) * np.sin(Y * 300 - X * 80) > 0.6)
        sh = mix(np.broadcast_to(col(0x5a1a2a), img.shape), col(0xc8a050), pat * 0.8)
        img = np.where(is_bot[..., None], col(0x16161a) * twill(n)[..., None], sh * fab[..., None])
    return np.clip(img, 0, 1)


# ------------------------------------------------------------------ fitting the mid level
def base_bvh():
    tris = []
    for f in FACES:
        ids = [i for i, _ in f]
        tris.append((ids[0], ids[1], ids[2]))
        if len(ids) == 4: tris.append((ids[0], ids[2], ids[3]))
    bvh = BVHTree.FromPolygons([tuple(p) for p in V[:NB]], tris)
    return bvh, tris
BVH, TRIS = base_bvh()


def bary(p, a, b, c):
    v0, v1, v2 = b - a, c - a, p - a
    d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
    den = d00 * d11 - d01 * d01 or 1e-12
    vv = (d11 * d20 - d01 * d21) / den; ww = (d00 * d21 - d01 * d20) / den
    return np.clip(np.array([1 - vv - ww, vv, ww]), 0, 1)


def mid_level(ob, ratio):
    md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = ratio; md.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh()
    me.calc_loop_triangles()
    uvd = me.uv_layers.active.data
    verts, refs, w, off, uv, idx = {}, [], [], [], [], []
    for tri in me.loop_triangles:
        for li in tri.loops:
            vi = me.loops[li].vertex_index; t = tuple(round(c, 6) for c in uvd[li].uv)
            key = (vi, t)
            if key not in verts:
                p = np.array(me.vertices[vi].co)
                loc, nrm, fi, dist = BVH.find_nearest(Vector(p))
                a, b, c = TRIS[fi]
                bw = bary(np.array(loc), V[a], V[b], V[c]); bw /= bw.sum()
                q = bw[0] * V[a] + bw[1] * V[b] + bw[2] * V[c]
                verts[key] = len(refs); refs.append((a, b, c)); w.append(bw); off.append(p - q); uv.append(t)
            idx.append(verts[key])
    ob.evaluated_get(dg).to_mesh_clear(); ob.modifiers.remove(md)
    return dict(refs=np.array(refs), w=np.array(w), off=np.array(off), uv=np.array(uv), idx=np.array(idx))


def near_level(g, used):
    verts, refs, w, off, uv, idx = {}, [], [], [], [], []
    for f in g['faces']:
        tri = [f[0], f[1], f[2]] + ([f[0], f[2], f[3]] if len(f) == 4 else [])
        for vi, t in tri:
            key = (vi, t)
            if key not in verts:
                verts[key] = len(refs); refs.append((vi, vi, vi)); w.append((1.0, 0.0, 0.0)); off.append(N[vi] * g['thick'][vi]); uv.append(tuple(VT[t]))
            idx.append(verts[key])
    return dict(refs=np.array(refs), w=np.array(w), off=np.array(off), uv=np.array(uv), idx=np.array(idx))


# ------------------------------------------------------------------ the file
class Glb:
    def __init__(self): self.bin = bytearray(); self.j = {'asset': {'version': '2.0', 'generator': 'outfits_r10.py'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'materials': [], 'textures': [], 'images': [], 'extensionsUsed': ['KHR_mesh_quantization']}
    def view(self, data, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        bv = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if target: bv['target'] = target
        self.bin += data; self.j['bufferViews'].append(bv); return len(self.j['bufferViews']) - 1
    def acc(self, arr, ctype, typ, normalized=False, target=34962):
        a = {'bufferView': self.view(arr.tobytes(), target), 'componentType': ctype, 'count': int(arr.shape[0]), 'type': typ}
        if normalized: a['normalized'] = True
        if typ == 'VEC3' and ctype == 5126: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        self.j['accessors'].append(a); return len(self.j['accessors']) - 1
    def image(self, data, mime):
        self.j['images'].append({'bufferView': self.view(data), 'mimeType': mime}); self.j['textures'].append({'source': len(self.j['images']) - 1})
        self.j['materials'].append({'name': f'm{len(self.j["materials"])}', 'pbrMetallicRoughness': {'baseColorTexture': {'index': len(self.j['textures']) - 1}, 'metallicFactor': 0, 'roughnessFactor': 0.9}})
        return len(self.j['materials']) - 1
    def mesh(self, name, L, mat, extras):
        os_ = float(max(np.abs(L['off']).max(), 1e-6))
        attrs = {
            '_REFS': self.acc(L['refs'].astype(np.uint16), 5123, 'VEC3'),
            '_BARY': self.acc(np.round(np.clip(L['w'], 0, 1) * 65535).astype(np.uint16), 5123, 'VEC3', True),
            '_OFF': self.acc(np.round(L['off'] / os_ * 32767).astype(np.int16), 5122, 'VEC3', True),
            'TEXCOORD_0': self.acc(np.round(np.stack([L['uv'][:, 0], 1 - L['uv'][:, 1]], 1).clip(0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', True),
        }
        ind = self.acc(L['idx'].astype(np.uint16), 5123, 'SCALAR', target=34963)
        self.j['meshes'].append({'name': name, 'primitives': [{'attributes': attrs, 'indices': ind, 'material': mat}], 'extras': {**extras, 'offScale': os_}})
        self.j['nodes'].append({'name': name, 'mesh': len(self.j['meshes']) - 1}); self.j['scenes'][0]['nodes'].append(len(self.j['nodes']) - 1)
    def write(self, path):
        while len(self.bin) % 4: self.bin.append(0)
        self.j['buffers'] = [{'byteLength': len(self.bin)}]
        js = json.dumps(self.j, separators=(',', ':')).encode()
        while len(js) % 4: js += b' '
        out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.bin)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin)
        open(path, 'wb').write(out)


def main():
    from PIL import Image
    want = sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] != 'all' else list(G)
    reset()
    body = body_object()
    glb = Glb(); report = {}
    os.makedirs(os.path.join(TMP, 'r10'), exist_ok=True)
    for name in want:
        spec = G[name]
        g = build(name, spec)
        ob, used, _ = garment_object(name, g)
        global EXT, VALID
        pos = bake(ob, 'EMIT', SIZE, 'POS'); limb = bake(ob, 'EMIT', SIZE, 'LIMB')
        EXT = (V[:NB].max(0) - V[:NB].min(0)); VALID = ~(pos > 0.999).all(-1)
        ao = bake(ob, 'AO', AO_SIZE, distance=0.6, samples=int(os.environ.get('NH_SAMPLES', '24')))[..., 0]
        ao = up(blur(ao, 1), SIZE)
        img = paint(spec['paint'], pos, limb, SIZE)
        seam, stitch = uv_seams(ob, SIZE)
        shade = (0.35 + 0.65 * ao) * (1 - 0.22 * blur(seam, 1)) * (1 - 0.12 * stitch)
        img = np.clip(img * shade[..., None], 0, 1)
        rgb = (np.flipud(img) * 255).astype(np.uint8)            # (Blender's rows are bottom-up)
        bio = io.BytesIO(); Image.fromarray(rgb, 'RGB').save(bio, 'WEBP', quality=80, method=6)
        Image.fromarray(rgb, 'RGB').resize((256, 256)).save(os.path.join(TMP, 'r10', f'{name}.png'))
        mat = glb.image(bio.getvalue(), 'image/webp')
        L0 = near_level(g, used)
        L1 = mid_level(ob, 0.14)
        ext = {'kind': 'outfit', 'label': spec['label'], 'del': g['dl'], 'sleeve': spec['sleeve'], 'leg': spec['legc'], 'bare': bool(spec.get('bare'))}
        glb.mesh(name, L0, mat, ext); glb.mesh(f'{name}_lod1', L1, mat, {'kind': 'outfit'})
        report[name] = dict(near_tris=len(L0['idx']) // 3, mid_tris=len(L1['idx']) // 3, verts=len(L0['refs']), tex_kb=len(bio.getvalue()) // 1024)
        print(name, report[name], flush=True)
        bpy.data.objects.remove(ob)
    path = os.path.join(OUT, 'outfits_r10.glb')
    glb.write(path)
    print(f'wrote {path}: {os.path.getsize(path) // 1024} KB')
    json.dump(report, open(os.path.join(TMP, 'r10', 'report.json'), 'w'), indent=1)


main()
