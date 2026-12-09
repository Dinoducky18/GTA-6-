# People HD (round 25): the close-up texture sets for the people, made here from the people pack's own CC0 sources.
#
#   python3 -I web/tools/people_hd.py [--size 2048] [--small 1024]
#       (after node web/tools/fetch_assets.mjs --only people; numpy and Pillow, as the other tools)
#
# What it writes (web/assets/peoplehd/, not committed; web/build.mjs and the packs read it):
#   phd_detail_<N>.webp     the skin's fine detail, shared by every skin (same layout as the MakeHuman skins):
#                           R, G  the surface's tilt (a normal map in the texture's own directions: pores, the fine
#                                 criss-cross grooves of skin, lip lines, the crease of the eyelid, knuckles, neck rings)
#                           B     roughness (oily forehead and nose, wet lips, drier cheeks and body)
#                           A     cavity: how far a point lies in a groove (darkens and dulls the pores)
#   phd_fabric_<N>.webp     sixteen woven, knitted and leather surfaces in a 4 x 4 grid, each repeating seamlessly:
#                           R, G  tilt; B  shading in the gaps between threads; A  fibre sheen
#   phd_skin_<name>.webp    (at the large size only) each of the sixteen skins at 2048 px: the MakeHuman painting at
#                           its full size with pore-level colour added; A how thin the flesh is (ears, nostrils,
#                           eyelids, fingers), for light that passes through
#   phd_brow_<name>.webp, phd_lashes.webp   brows and lashes at their full 512 px (the pack keeps them at 256)
#   index.json              every file with its size and SHA-256, the sources and the licence
#
# Sources: the skins, brows and lashes of the MakeHuman system assets (CC0 1.0) and the hm08 base mesh's layout and
# shape (CC0 1.0), as downloaded by web/tools/people_assets.mjs into web/assets/src/people/. Everything else is drawn
# by the arithmetic below (random numbers from fixed seeds): no photograph, scan or face of anyone, nothing from any
# other game. The output is CC0 like its sources.
import sys, os, json, hashlib, time
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.dirname(HERE)
PEOPLE = os.path.join(WEB, 'assets', 'people')
SRC = os.path.join(WEB, 'assets', 'src', 'people', 'pack')
OUT = os.path.join(WEB, 'assets', 'peoplehd')
args = sys.argv[1:]
def opt(n, d):
    return int(args[args.index(n) + 1]) if n in args else d
BIG, SMALL = opt('--size', 2048), opt('--small', 1024)
T = {'f32': np.float32, 'u16': np.uint16, 'u8': np.uint8, 'i16': np.int16, 'u32': np.uint32}
t0 = time.time()
def log(s):
    print(f'[people_hd {time.time() - t0:5.1f}s] {s}', flush=True)

meta = json.load(open(os.path.join(PEOPLE, 'people.json')))
binb = open(os.path.join(PEOPLE, 'people.bin'), 'rb').read()
def view(r):
    return np.frombuffer(binb, T[r['t']], r['n'], r['o'])
V = view(meta['base']).reshape(-1, 3).astype(np.float64)
bmap = view(meta['body']['map']).astype(np.int64)
buv = view(meta['body']['uv']).reshape(-1, 2).astype(np.float64) / 65535.0
bidx = view(meta['body']['idx']).reshape(-1, 3).astype(np.int64)
wI = view(meta['weights']['i']).reshape(-1, 4)
wW = view(meta['weights']['w']).reshape(-1, 4).astype(np.float64) / 255.0
bones = [b['name'] for b in meta['bones']]
def J(name):
    s = meta['joints'][name]
    return V[s:s + 8].mean(0)

# ------------------------------------------------------------------ the base mesh laid flat on the texture
# Per texel: where on the body it is (base mesh units, 0.1 m), its normal, and how much it belongs to some bones.
def bone_set(pat):
    import re
    return np.array([1.0 if re.match(pat, n) else 0.0 for n in bones])
def wsum(sel):
    return (wW * sel[wI]).sum(1)
nb = len(V)
wHead = wsum(bone_set(r'^head$'))
wHand = wsum(bone_set(r'^(hand|thumb|index|middle|ring|pinky)'))
wFing = wsum(bone_set(r'^(thumb|index|middle|ring|pinky)'))
wNeck = wsum(bone_set(r'^neck'))
# vertex normals of the base mesh (body triangles)
vn = np.zeros((nb, 3))
A, B, C = V[bmap[bidx[:, 0]]], V[bmap[bidx[:, 1]]], V[bmap[bidx[:, 2]]]
fn = np.cross(B - A, C - A)
for k in range(3):
    np.add.at(vn, bmap[bidx[:, k]], fn)
vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12

def rasterise(N):
    """attribute images (N x N, row 0 = top of the picture = v 1) of the body's triangles"""
    attrs = np.concatenate([V, vn, np.stack([wHead, wHand, wFing, wNeck], 1)], 1)      # per base vertex: 10 values
    out = np.zeros((N, N, attrs.shape[1]), np.float32)
    cov = np.zeros((N, N), np.uint8)
    P = np.stack([buv[:, 0] * N - 0.5, (1 - buv[:, 1]) * N - 0.5], 1)      # pixel centres
    for t in range(len(bidx)):
        i0, i1, i2 = bidx[t]
        p0, p1, p2 = P[i0], P[i1], P[i2]
        x0, x1 = int(np.floor(min(p0[0], p1[0], p2[0]))), int(np.ceil(max(p0[0], p1[0], p2[0])))
        y0, y1 = int(np.floor(min(p0[1], p1[1], p2[1]))), int(np.ceil(max(p0[1], p1[1], p2[1])))
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, N - 1), min(y1, N - 1)
        if x1 < x0 or y1 < y0:
            continue
        d = (p1[1] - p2[1]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[1] - p2[1])
        if abs(d) < 1e-12:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        l0 = ((p1[1] - p2[1]) * (xs - p2[0]) + (p2[0] - p1[0]) * (ys - p2[1])) / d
        l1 = ((p2[1] - p0[1]) * (xs - p2[0]) + (p0[0] - p2[0]) * (ys - p2[1])) / d
        l2 = 1 - l0 - l1
        m = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
        if not m.any():
            continue
        a0, a1, a2 = attrs[bmap[i0]], attrs[bmap[i1]], attrs[bmap[i2]]
        val = l0[m, None] * a0 + l1[m, None] * a1 + l2[m, None] * a2
        out[ys[m], xs[m]] = val
        cov[ys[m], xs[m]] = 1
    # spread a few texels past the edges of the islands (so filtering and lower levels do not pull in empty texture)
    for _ in range(6):
        e = cov == 0
        if not e.any():
            break
        acc = np.zeros_like(out); n = np.zeros((N, N), np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            c = np.roll(cov, (dy, dx), (0, 1)); o = np.roll(out, (dy, dx), (0, 1))
            acc += o * c[..., None]; n += c
        fill = e & (n > 0)
        out[fill] = acc[fill] / n[fill, None]
        cov[fill] = 1
    return out, cov

# ------------------------------------------------------------------ noise
rng = np.random.default_rng(250125)
def cells(N, cell, seed, jitter=0.9):
    """distance (in cells) to the nearest and second-nearest point of a jittered grid; periodic over the picture"""
    g = max(1, int(round(N / cell)))
    r = np.random.default_rng(seed)
    pts = r.random((g, g, 2)) * jitter + (1 - jitter) / 2
    ys, xs = np.mgrid[0:N, 0:N].astype(np.float32)
    fx, fy = xs / N * g, ys / N * g
    ix, iy = np.floor(fx).astype(np.int32), np.floor(fy).astype(np.int32)
    d1 = np.full((N, N), 9.0, np.float32); d2 = np.full((N, N), 9.0, np.float32); idn = np.zeros((N, N), np.float32)
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            cx, cy = ix + ox, iy + oy
            p = pts[cy % g, cx % g]
            dx, dy = cx + p[..., 0] - fx, cy + p[..., 1] - fy
            d = np.sqrt(dx * dx + dy * dy)
            nearer = d < d1
            d2 = np.where(nearer, d1, np.minimum(d2, d))
            idn = np.where(nearer, ((cx % g) * 7919 + (cy % g) * 104729) % 1000 / 1000.0, idn)
            d1 = np.where(nearer, d, d1)
    return d1, d2, idn
def value_noise(N, cells_n, seed):
    """smooth periodic noise, 0..1"""
    r = np.random.default_rng(seed)
    g = r.random((cells_n, cells_n)).astype(np.float32)
    ys, xs = np.mgrid[0:N, 0:N].astype(np.float32)
    fx, fy = xs / N * cells_n, ys / N * cells_n
    ix, iy = np.floor(fx).astype(np.int32), np.floor(fy).astype(np.int32)
    tx, ty = fx - ix, fy - iy
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    a, b = g[iy % cells_n, ix % cells_n], g[iy % cells_n, (ix + 1) % cells_n]
    c, d = g[(iy + 1) % cells_n, ix % cells_n], g[(iy + 1) % cells_n, (ix + 1) % cells_n]
    return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty
def fbm(N, base, octaves, seed):
    s, amp, tot = np.zeros((N, N), np.float32), 1.0, 0.0
    for o in range(octaves):
        s += value_noise(N, base * 2 ** o, seed + o) * amp; tot += amp; amp *= 0.5
    return s / tot
def blur(a, r):
    """box blur, three passes (about a Gaussian), wrapping"""
    for _ in range(3):
        for ax in (0, 1):
            acc = np.zeros_like(a)
            for k in range(-r, r + 1):
                acc += np.roll(a, k, ax)
            a = acc / (2 * r + 1)
    return a
def sst(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)

# ------------------------------------------------------------------ the skin's detail
def skin_detail(N):
    log(f'skin detail {N}: laying the body out')
    att, cov = rasterise(N)
    X, Y, Z = att[..., 0], att[..., 1], att[..., 2]
    nz = att[..., 5]
    head, hand, fing, neck = att[..., 6], att[..., 7], att[..., 8], att[..., 9]
    eL, eR, mouth, jaw = J('l-eye'), J('r-eye'), J('mouth'), J('jaw')
    ax = np.abs(X)
    front = head * sst(0.0, 0.6, nz)                       # the face (head, facing forward)
    k = N / 2048.0                                         # (sizes below are in texels of the large size)
    # regions (base units: 1 = 10 cm)
    deye = np.sqrt((ax - eL[0]) ** 2 + ((Y - eL[1]) * 1.4) ** 2)
    lids = front * sst(0.24, 0.12, deye) * (Z > eL[2] - 0.25)
    under = front * sst(0.2, 0.08, np.sqrt((ax - eL[0]) ** 2 + ((Y - (eL[1] - 0.17)) * 2.4) ** 2))
    nose = front * sst(0.2, 0.08, ax) * sst(eL[1] - 0.05, eL[1] - 0.15, Y) * sst(mouth[1] + 0.1, mouth[1] + 0.2, Y)
    forehead = front * sst(eL[1] + 0.25, eL[1] + 0.4, Y) * sst(0.9, 0.5, ax)
    chin = front * sst(mouth[1] - 0.25, mouth[1] - 0.4, Y) * sst(0.5, 0.2, ax)
    cheeks = front * sst(0.15, 0.35, ax) * sst(0.9, 0.6, ax) * sst(mouth[1] - 0.05, mouth[1] + 0.1, Y) * sst(eL[1] - 0.05, eL[1] - 0.2, Y)
    # the lips: where the painting is redder than its surroundings, round the mouth
    ref = np.asarray(Image.open(os.path.join(SRC, 'skins', 'young_caucasian_female', 'young_lightskinned_female_diffuse.png')).convert('RGB').resize((N, N), Image.LANCZOS), np.float32) / 255
    red = ref[..., 0] - ref[..., 1]
    red_loc = red - blur(red, int(10 * k) + 1)
    near_mouth = front * sst(0.42, 0.25, np.sqrt((ax * 0.75) ** 2 + ((Y - mouth[1]) * 1.6) ** 2))
    lips = np.clip(sst(0.004, 0.03, red_loc) * near_mouth * 1.3, 0, 1)
    lips = blur(lips, max(1, int(2 * k)))
    ears = head * sst(0.62, 0.72, ax) * sst(-0.2, 0.4, Z) * (Y < eL[1] + 0.35) * (Y > mouth[1] - 0.2)
    scalp = head * sst(eL[1] + 0.55, eL[1] + 0.75, Y + 0.3 * sst(0.3, 0.9, -Z))
    beard = front * sst(eL[1] - 0.45, eL[1] - 0.6, Y) * (1 - lips)
    body = 1 - head
    log('  skin detail: pores and grooves')
    # 1. the criss-cross grooves of skin: the edges of small cells, stretched a little along the body (flatter on the face)
    d1, d2, _ = cells(N, 3.0 * k, 11)
    grooves = sst(0.12, 0.0, d2 - d1)
    d1b, d2b, _ = cells(N, 5.5 * k, 12)
    grooves = np.maximum(grooves * 0.6, sst(0.1, 0.0, d2b - d1b) * 0.5)
    # 2. pores: small pits at their own grid, larger and denser on the nose and cheeks, few on the lids, none on the lips
    p1, _, pid = cells(N, 3.0 * k, 13)
    pr = 0.18 + 0.12 * nose + 0.06 * cheeks + 0.04 * forehead - 0.08 * lids
    pores = sst(pr, pr * 0.35, p1) * (0.55 + 0.45 * (pid > 0.35)) * (1 - lips) * (1 - 0.7 * lids)
    pores *= 0.35 + 0.65 * (front + 0.4 * neck + 0.3 * body).clip(0, 1)
    # 3. low bumps, faint
    bumps = fbm(N, 160, 3, 14) - 0.5
    h = -grooves * (0.4 - 0.25 * lips - 0.15 * lids) - pores * (0.9 + 0.5 * nose) + bumps * 0.2
    # 4. lines of their own: the lips' fine upright lines, the eyelid's crease and fine lines under the eye, rings round
    #    the neck, the creases across knuckles and finger joints
    lipl = (np.sin(ax * 260.0 + 3 * fbm(N, 96, 2, 15)) * 0.5 + 0.5) ** 6
    h -= lipl * lips * 0.8
    crease = np.exp(-(((np.sqrt((ax - eL[0]) ** 2 + ((Y - eL[1]) * 1.25) ** 2)) - 0.2) / 0.016) ** 2) * front * (Y > eL[1]) * (Z > eL[2] - 0.2)
    h -= crease * 0.9
    ufl = (np.sin((Y - eL[1]) * 420.0 + 2 * fbm(N, 64, 2, 16)) * 0.5 + 0.5) ** 8
    h -= ufl * under * 0.5
    nk = (np.sin(Y * 95.0 + 2.5 * fbm(N, 32, 2, 17)) * 0.5 + 0.5) ** 10 * neck * (1 - head) * sst(0.2, 0.6, nz + 0.5)
    h -= nk * 0.9
    kn = (np.sin(np.sqrt((X - J('l-hand')[0] * np.sign(X)) ** 2 + (Y - J('l-hand')[1]) ** 2) * 160.0) * 0.5 + 0.5) ** 12 * fing
    h -= kn * 0.9
    # only the fine detail: a region's pores and grooves change its mean height, which would tilt the whole region
    h = h - blur(h, max(2, int(10 * k)))
    h *= cov
    # the normal from the height (in the picture's own directions: u to the right, v up), its strength by how close
    # the detail is: pores read at a few pixels
    s = 1.1 / k ** 0.5
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * s
    gy = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * s      # (row 0 is the top: v grows upwards)
    n = np.stack([-gx, -gy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    # roughness: oily T-zone, wet lips, dry cheeks and body, the scalp under hair; pores and grooves duller
    rough = 0.56 - 0.12 * forehead - 0.14 * nose - 0.06 * chin - 0.24 * lips - 0.04 * lids + 0.04 * cheeks + 0.06 * body + 0.12 * scalp + 0.04 * hand
    rough += 0.08 * pores + 0.05 * grooves + (fbm(N, 24, 3, 18) - 0.5) * 0.06
    rough = np.clip(rough, 0.18, 0.9)
    cav = np.clip(1.0 - pores * 0.55 - grooves * 0.22 - crease * 0.4 - lipl * lips * 0.25 - nk * 0.3 - kn * 0.3, 0, 1)
    img = np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, rough, cav], -1)
    thin = np.clip(ears * 1.0 + nose * sst(0.08, 0.16, ax) * 0.55 + lids * 0.6 + fing * 0.7 + lips * 0.35, 0, 1)
    thin = blur(thin, max(1, int(3 * k)))
    regions = dict(lips=lips, beard=beard, nose=nose, cheeks=cheeks, under=under, pores=pores, grooves=grooves, cov=cov)
    return img, thin, regions

def save(arr, name, q, lossless=False):
    os.makedirs(OUT, exist_ok=True)
    a = np.clip(arr * 255 + 0.5, 0, 255).astype(np.uint8)
    im = Image.fromarray(a, 'RGBA' if a.shape[-1] == 4 else 'RGB')
    p = os.path.join(OUT, name)
    if lossless:
        im.save(p, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    else:
        im.save(p, 'WEBP', quality=q, alpha_quality=90, method=6, exact=True)  # (exact: keep the colour where alpha is 0)
    log(f'  {name}: {os.path.getsize(p) / 1e6:.2f} MB')
    return name

# ------------------------------------------------------------------ fabrics
FABRICS = ['plain', 'twill', 'jersey', 'pique', 'rib', 'herringbone', 'satin', 'canvas',
           'leather', 'suede', 'terry', 'ripstop', 'corduroy', 'linen', 'felt', 'mesh']
def fabric(kind, M, seed):
    """one seamless tile (M x M): height, gap shading, sheen"""
    ys, xs = np.mgrid[0:M, 0:M].astype(np.float32) / M
    TAU = 2 * np.pi
    def wn(c, s):
        return value_noise(M, c, seed + s) - 0.5
    sheen = np.zeros((M, M), np.float32)
    if kind in ('plain', 'canvas', 'linen', 'ripstop'):
        n = {'plain': 32, 'canvas': 16, 'linen': 24, 'ripstop': 40}[kind]
        u, v = xs * n, ys * n
        wx = np.sin(u * TAU) * 0.5 + 0.5; wy = np.sin(v * TAU) * 0.5 + 0.5
        over = (np.floor(u) + np.floor(v)) % 2
        warp = (np.abs(np.sin(u * np.pi)) ** 0.6) * (0.6 + 0.4 * np.cos(v * TAU + over * np.pi))
        weft = (np.abs(np.sin(v * np.pi)) ** 0.6) * (0.6 + 0.4 * np.cos(u * TAU + (1 - over) * np.pi))
        h = np.maximum(warp, weft)
        if kind == 'linen':
            h *= 0.8 + 0.5 * (value_noise(M, 12, seed + 3) > 0.62) * (np.sin(v * TAU * 0.5) ** 2)      # slubs
        if kind == 'ripstop':
            g = ((np.floor(u) % 8 == 0) | (np.floor(v) % 8 == 0)).astype(np.float32)
            h = h * 0.7 + g * 0.5
        sheen = h * 0.3
        del wx, wy
    elif kind in ('twill', 'herringbone', 'satin'):
        n = {'twill': 40, 'herringbone': 32, 'satin': 64}[kind]
        u, v = xs * n, ys * n
        if kind == 'herringbone':
            band = (np.floor(xs * 8) % 2) * 2 - 1
            d = u + v * band
        elif kind == 'satin':
            d = u * 4 + v * 0.0 + np.floor(v) * 2.0
        else:
            d = u + v
        h = (np.sin(d * TAU / (2 if kind != 'satin' else 4)) * 0.5 + 0.5) ** 1.5
        h = h * 0.75 + (np.abs(np.sin(u * np.pi * (1 if kind != 'satin' else 0.25)))) * 0.25
        sheen = h * (0.6 if kind == 'satin' else 0.25)
    elif kind in ('jersey', 'rib', 'pique', 'terry', 'mesh'):
        n = {'jersey': 36, 'rib': 20, 'pique': 28, 'terry': 30, 'mesh': 14}[kind]
        u, v = xs * n, ys * n * 1.3
        # knitted loops: V shapes in columns
        cu = np.abs((u % 1) - 0.5) * 2
        loop = np.abs(np.sin(((v % 1) + cu * 0.45) * np.pi))
        h = loop * (1 - 0.6 * cu ** 4)
        if kind == 'rib':
            h = h * 0.5 + (np.sin(u * TAU * 0.5) * 0.5 + 0.5) * 0.7
        if kind == 'pique':
            hc, _, _ = cells(M, M / n * 1.4, seed + 5)
            h = h * 0.5 + sst(0.45, 0.2, hc) * 0.6
        if kind == 'terry':
            hc, _, _ = cells(M, M / n * 0.8, seed + 6)
            h = sst(0.5, 0.1, hc) * (0.7 + 0.3 * h)
        if kind == 'mesh':
            hc, _, _ = cells(M, M / n, seed + 7, jitter=0.1)
            h = sst(0.25, 0.4, hc) * h
        sheen = h * 0.15
    elif kind == 'corduroy':
        n = 22
        u = xs * n
        h = np.abs(np.sin(u * np.pi)) ** 0.5
        h = h * (0.9 + 0.1 * (np.sin(ys * TAU * 90) * 0.5 + 0.5))
        sheen = h * 0.4
    elif kind in ('leather', 'suede', 'felt'):
        if kind == 'leather':
            d1, d2, _ = cells(M, M / 46, seed + 8)
            h = 1 - sst(0.0, 0.18, d2 - d1) * 0.8 + wn(16, 9) * 0.3
            d1, d2, _ = cells(M, M / 140, seed + 10)
            h -= sst(0.0, 0.12, d2 - d1) * 0.15
            sheen = h * 0.3
        else:
            f = fbm(M, 64 if kind == 'suede' else 32, 4, seed + 11)
            fine = value_noise(M, 256, seed + 12)
            h = f * 0.6 + fine * 0.4
            sheen = (fine - 0.5) * 0.4 + 0.4
    else:
        h = np.zeros((M, M), np.float32)
    h = h + wn(8, 20) * 0.15
    h = (h - h.min()) / (np.ptp(h) + 1e-6)
    s = {'leather': 3.0, 'suede': 1.5, 'felt': 1.2, 'satin': 2.0}.get(kind, 4.0) * M / 512
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * s
    gy = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * s
    nn = np.stack([-gx, -gy, np.ones_like(h)], -1)
    nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    ao = 0.55 + 0.45 * sst(0.0, 0.7, h)
    sheen = np.clip(sheen + 0.2, 0, 1)
    return np.stack([nn[..., 0] * 0.5 + 0.5, nn[..., 1] * 0.5 + 0.5, ao, 0.5 + 0.5 * sheen], -1)      # (sheen as 0.5 .. 1, as the skins' alpha)
def fabric_atlas(N):
    M = N // 4
    out = np.zeros((N, N, 4), np.float32)
    for i, kind in enumerate(FABRICS):
        r, c = i // 4, i % 4
        out[r * M:(r + 1) * M, c * M:(c + 1) * M] = fabric(kind, M, 300 + i * 31)
    return out

# ------------------------------------------------------------------ the skins at 2048, with colour at the size of pores
def skin_colour(name, src_dir, N, regions, thin):
    srcp = os.path.join(SRC, 'skins', src_dir, f'{name}.png')
    im = Image.open(srcp).convert('RGB')
    if im.size[0] != N:
        im = im.resize((N, N), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    lin = a ** 2.2
    lum = lin.mean(-1, keepdims=True)
    dark = float(np.median(lum[regions['cov'] > 0])) < 0.12
    # pores and grooves a shade darker and warmer; a faint mottle of blood under the skin; redder lips at their edges;
    # the beard's shadow under the skin for the painted male faces (the game draws stubble itself: only a trace here)
    pore = regions['pores'][..., None]; grv = regions['grooves'][..., None]
    lin = lin * (1 - pore * np.array([0.09, 0.11, 0.12]) * (0.7 if dark else 1.0) - grv * np.array([0.035, 0.04, 0.045]))
    # tiny spots of pigment, lighter and darker, everywhere (skin is never one flat colour at the size of pores)
    sp, _, sid = cells(N, 2.6 * N / 2048, 33)
    spot = sst(0.32, 0.12, sp) * (sid - 0.5)[...]
    lin = lin * (1 + spot[..., None] * np.array([0.07, 0.08, 0.09]))
    # fine red threads of blood vessels on the nose and cheeks
    ves = sst(0.06, 0.0, np.abs(fbm(N, 40, 3, 34) - 0.5)) * (regions['nose'] + regions['cheeks'])
    lin = lin * (1 + ves[..., None] * np.array([0.06, -0.05, -0.04]))
    mott = (fbm(N, 48, 4, 31) - 0.5)[..., None]
    lin = lin * (1 + mott * np.array([0.05, -0.02, -0.03]))
    cheek = (regions['cheeks'] + regions['nose'] * 0.6)[..., None]
    lin = lin * (1 + cheek * np.array([0.05, -0.025, -0.02]) * (0.5 if dark else 1.0))
    lips = regions['lips'][..., None]
    lin = lin * (1 + lips * np.array([0.04, -0.03, -0.02]))
    out = np.clip(lin, 0, 1) ** (1 / 2.2)
    # the folds baked in Blender for every skin of the game (web/models/people/detail_skin_ao.webp), with the same rule as
    # the game applies to its 1024 px skins (src/game/peoplemodels.js applyDetail), so near and far match
    aop = os.path.join(WEB, 'models', 'people', 'detail_skin_ao.webp')
    if os.path.exists(aop):
        ao = np.asarray(Image.open(aop).convert('L').resize((N, N), Image.BILINEAR), np.float32) / 255
        kk = 0.45 + 0.55 * ao ** 0.85
        out = out * np.stack([kk, kk ** 1.08, kk ** 1.15], -1)
    # (alpha 0.5 .. 1: never near 0, so that nothing on the way multiplies the colour away; the game reads a * 2 - 1)
    return np.concatenate([out, 0.5 + 0.5 * thin[..., None]], -1)

SKIN_DIRS = {}
for d in sorted(os.listdir(os.path.join(SRC, 'skins'))):
    for f in os.listdir(os.path.join(SRC, 'skins', d)):
        if f.endswith('_diffuse.png') or '_diffuse' in f:
            SKIN_DIRS[f[:-4]] = d

def sha(p):
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()

def main():
    files = []
    # the shared detail at both sizes (made at the large size; the small one by averaging, so it is the same surface)
    det, thin, reg = skin_detail(BIG)
    files.append(save(det, f'phd_detail_{BIG}.webp', 92))
    small = np.asarray(Image.fromarray(np.clip(det * 255 + 0.5, 0, 255).astype(np.uint8), 'RGBA').resize((SMALL, SMALL), Image.BOX), np.float32) / 255
    # (the tilt averaged down: renormalised so it is still a direction)
    nx, ny = small[..., 0] * 2 - 1, small[..., 1] * 2 - 1
    nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0.01, 1))
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    small[..., 0], small[..., 1] = nx / l * 0.5 + 0.5, ny / l * 0.5 + 0.5
    files.append(save(small, f'phd_detail_{SMALL}.webp', 90))
    log('fabrics')
    fa = fabric_atlas(BIG)
    files.append(save(fa, f'phd_fabric_{BIG}.webp', 90))
    fs_ = np.asarray(Image.fromarray(np.clip(fa * 255 + 0.5, 0, 255).astype(np.uint8), 'RGBA').resize((SMALL, SMALL), Image.BOX), np.float32) / 255
    files.append(save(fs_, f'phd_fabric_{SMALL}.webp', 88))
    log('skins')
    skins = []
    for s in meta['skinNames']:
        src = next(k for k in SKIN_DIRS if k.replace('_diffuse', '').replace('skinned', '') == s)
        img = skin_colour(src, SKIN_DIRS[src], BIG, reg, thin)
        skins.append(save(img, f'phd_skin_{s}.webp', 92))
    files += skins
    log('brows and lashes at 512')
    brows = []
    for b in meta['brows']:
        p = os.path.join(SRC, 'eyebrows', b, f'{b}.png')
        im = Image.open(p).convert('RGBA').resize((512, 512), Image.LANCZOS)
        brows.append(save(np.asarray(im, np.float32) / 255, f'phd_brow_{b}.webp', 90))
    im = Image.open(os.path.join(SRC, 'eyelashes', 'eyelashes01', 'eyelashes01.png')).convert('RGBA').resize((512, 512), Image.LANCZOS)
    lashes = save(np.asarray(im, np.float32) / 255, 'phd_lashes.webp', 90)
    files += brows + [lashes]
    index = {
        'version': 1, 'big': BIG, 'small': SMALL, 'fabrics': FABRICS, 'skins': skins, 'skinNames': meta['skinNames'], 'brows': brows, 'lashes': lashes,
        'detail': {str(BIG): f'phd_detail_{BIG}.webp', str(SMALL): f'phd_detail_{SMALL}.webp'}, 'fabric': {str(BIG): f'phd_fabric_{BIG}.webp', str(SMALL): f'phd_fabric_{SMALL}.webp'},
        'licence': 'CC0 1.0',
        'sources': 'MakeHuman system assets (skins, eyebrows, eyelashes; CC0 1.0) and the hm08 base mesh layout (CC0 1.0), files.makehumancommunity.org and github.com/makehumancommunity; '
                   'pores, grooves, lines, roughness, cavity, thickness and the sixteen fabrics drawn by web/tools/people_hd.py from fixed seeds',
        'files': [{'name': f, 'bytes': os.path.getsize(os.path.join(OUT, f)), 'sha256': sha(os.path.join(OUT, f))} for f in files],
    }
    json.dump(index, open(os.path.join(OUT, 'index.json'), 'w'), indent=1)
    tot = sum(f['bytes'] for f in index['files'])
    log(f'{len(files)} files, {tot / 1e6:.2f} MB -> {os.path.relpath(OUT, os.getcwd())}')

if __name__ == '__main__':
    main()
