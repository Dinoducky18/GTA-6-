# Test fixtures for web/test/aiupscale.mjs: 128 px crops of CC0 Poly Haven surfaces (at their 1024 px size) and the
# expected 2x results from the reference implementation (srref.py) with the game's weights file.
#   python3 -I makefixtures.py <dir of Poly Haven 2k jpgs> <weights.srw> <out dir>
import sys, os, json, struct, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from srref import conv3

src, wfile, out = sys.argv[1:4]
buf = open(wfile, 'rb').read()
n = struct.unpack('<I', buf[4:8])[0]
meta = json.loads(buf[8:8 + n]); off = (8 + n + 3) & ~3
h16 = np.frombuffer(buf[off:], np.float16).astype(np.float32)
layers, k = [], 0
for L in meta['layers']:
    w = h16[k:k + L['o'] * L['c'] * 9].reshape(L['o'], L['c'], 3, 3); k += w.size
    b = h16[k:k + L['o']]; k += L['o']
    a = None
    if L['prelu']: a = h16[k:k + L['o']]; k += L['o']
    layers.append((w, b, a))

def net(img):
    x = img.transpose(2, 0, 1); h = x
    for w, b, a in layers:
        h = conv3(h, w, b, True)
        if a is not None: h = np.where(h >= 0, h, h * a[:, None, None])
    H, W = img.shape[:2]
    o = h.reshape(3, 2, 2, H, W).transpose(0, 3, 1, 4, 2).reshape(3, 2 * H, 2 * W) + np.repeat(np.repeat(x, 2, 1), 2, 2)
    return o.transpose(1, 2, 0)
def backproject(up, lo):
    H, W, C = lo.shape
    d = up.reshape(H, 2, W, 2, C).mean((1, 3)) - lo
    out = up.copy()
    for Y in range(2 * H):
        yy = Y * 0.5 - 0.25; y0 = int(np.floor(yy)); fy = yy - y0; ya = y0 % H; yb = (ya + 1) % H
        xs = np.arange(2 * W) * 0.5 - 0.25; x0 = np.floor(xs).astype(int); fx = (xs - x0)[:, None]; xa = x0 % W; xb = (xa + 1) % W
        row = (d[ya, xa] * (1 - fx) + d[ya, xb] * fx) * (1 - fy) + (d[yb, xa] * (1 - fx) + d[yb, xb] * fx) * fy
        out[Y] -= row
    return out
def bicubic(lo):
    def cr(t): return np.array([((-t + 2) * t - 1) * t / 2, (((3 * t - 5) * t) * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, ((t - 1) * t * t) / 2])
    W0, W1 = cr(0.75), cr(0.25)
    def axis(a, ax):
        n = a.shape[ax]; outs = []
        for X in range(2 * n):
            x = X >> 1; wt, b = (W1, x - 1) if X & 1 else (W0, x - 2)
            outs.append(sum(wt[k] * np.take(a, (b + k) % n, axis=ax) for k in range(4)))
        return np.stack(outs, ax)
    return axis(axis(lo, 1), 0)

os.makedirs(out, exist_ok=True)
items = [('red_brick_diff', 'col', 300, 200), ('rock_face_diff', 'col', 600, 500), ('plastered_wall_04_nor_gl', 'nor', 400, 400), ('red_brick_rough', 'ar', 200, 600)]
index = []
for name, kind, x0, y0 in items:
    im = Image.open(os.path.join(src, name + '_2k.jpg')).convert('RGB').resize((1024, 1024), Image.BOX)
    crop = np.asarray(im, np.float32)[y0:y0 + 128, x0:x0 + 128] / 255
    q = (crop * 255 + 0.5).astype(np.uint8)
    Image.fromarray(q).save(os.path.join(out, f'{name}_128.png'))
    lo = q.astype(np.float32) / 255
    if kind == 'col':
        exp = backproject(net(lo), lo)
    else:
        two = np.stack([lo[..., 0], lo[..., 1]], -1)
        e2 = bicubic(two)
        if kind == 'nor':
            v = e2 * 2 - 1; l2 = (v ** 2).sum(-1, keepdims=True); k = np.where(l2 > 0.9999, 0.99995 / np.sqrt(np.maximum(l2, 1e-9)), 1.0); e2 = (v * k) * 0.5 + 0.5
        exp = np.stack([e2[..., 0], e2[..., 0], e2[..., 0]], -1)   # (the x / occlusion channel, the 'xy' layout's red)
        exp2 = e2[..., 1]
        Image.fromarray((np.clip(exp2, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, f'{name}_256_expected_a.png'))
    Image.fromarray((np.clip(exp, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, f'{name}_256_expected.png'))
    index.append({'name': name, 'kind': kind})
json.dump({'weights': meta['name'], 'items': index}, open(os.path.join(out, 'index.json'), 'w'), indent=1)
print('ok', index)
