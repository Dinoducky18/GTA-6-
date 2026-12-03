# Quality comparison: real 2048 px photo vs 2x from 1024 px by bicubic / Lanczos / the network.
#   python3 -I evalsr.py <dir of Poly Haven 2k jpgs> <x4v3.pth> <wdn.pth> <out dir> [crop]
import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from srref import load, net2x, run

src, p1, p2, out = sys.argv[1:5]
crop = int(sys.argv[5]) if len(sys.argv) > 5 else 256
os.makedirs(out, exist_ok=True)
A, B = load(p1), load(p2)
nets = {'ai_x4v3': net2x(A), 'ai_wdn': net2x(B), 'ai_mix50': net2x(A, B, 0.5)}

def psnr(a, b): return 10 * np.log10(1 / max(1e-12, np.mean((a - b) ** 2)))
def sharp(a):  # mean gradient magnitude of luminance (detail energy)
    y = a[..., :3] @ np.array([0.299, 0.587, 0.114]) if a.ndim == 3 else a
    return float(np.mean(np.abs(np.diff(y, axis=0))) + np.mean(np.abs(np.diff(y, axis=1))))
def back_project(up, lo, iters=1):
    # make box-down(up) == lo again (no colour shift): add the bilinear-upsampled residual
    for _ in range(iters):
        H, W = lo.shape[:2]
        d = up.reshape(H, 2, W, 2, -1).mean((1, 3)) - lo.reshape(H, W, -1)
        dimg = np.stack([np.asarray(Image.fromarray(d[..., c].astype(np.float32), 'F').resize((W * 2, H * 2), Image.BILINEAR)) for c in range(d.shape[-1])], -1)
        up = up - dimg.reshape(up.shape)
    return up
def f32(im): return np.asarray(im, np.float32) / 255
def to8(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))

rows = []
for f in sorted(os.listdir(src)):
    if not f.endswith('_2k.jpg'): continue
    kind = 'col' if '_diff_' in f else 'nor' if '_nor_' in f else 'rough'
    im = Image.open(os.path.join(src, f)).convert('RGB')
    big = im.resize((2048, 2048), Image.LANCZOS) if im.size != (2048, 2048) else im
    small = big.resize((1024, 1024), Image.BOX)       # what a 1024 px set holds (box: mip-like, the network's 2x equivalent)
    # a crop (input coords), the matching 2x region of the real one
    x0 = y0 = 512 - crop // 2
    lo = f32(small)[y0:y0 + crop, x0:x0 + crop]
    real = f32(big)[2 * y0:2 * (y0 + crop), 2 * x0:2 * (x0 + crop)]
    res = {'bicubic': f32(small.resize((2048, 2048), Image.BICUBIC))[2 * y0:2 * (y0 + crop), 2 * x0:2 * (x0 + crop)],
           'lanczos': f32(small.resize((2048, 2048), Image.LANCZOS))[2 * y0:2 * (y0 + crop), 2 * x0:2 * (x0 + crop)]}
    # the network sees a margin of 16 px round the crop (as the game's tiles do)
    m = 16
    lom = f32(small)[y0 - m:y0 + crop + m, x0 - m:x0 + crop + m]
    for name, L in nets.items():
        if kind == 'rough' and name != 'ai_x4v3': continue
        up = run(L, lom, wrap=False)[2 * m:-2 * m, 2 * m:-2 * m]
        res[name] = up
        res[name + '_bp'] = back_project(up, lo)
    if kind == 'nor':
        for k in list(res):
            v = res[k] * 2 - 1; v /= np.linalg.norm(v, axis=-1, keepdims=True) + 1e-8; res[k] = v * 0.5 + 0.5
    row = {'file': f, 'kind': kind, 'real_sharp': round(sharp(real), 4)}
    for k, v in res.items():
        row[k] = {'psnr': round(float(psnr(np.clip(v, 0, 1), real)), 2), 'sharp': round(float(sharp(np.clip(v, 0, 1)) / sharp(real)), 3),
                  'mean_shift': round(float(np.abs(np.clip(v, 0, 1).mean((0, 1)) - real.mean((0, 1))).max() * 255), 2)}
        if kind == 'nor':
            a = (np.clip(v, 0, 1) * 2 - 1); b = real * 2 - 1
            row[k]['deg'] = round(float(np.degrees(np.arccos(np.clip((a * b).sum(-1) / (np.linalg.norm(a, axis=-1) * np.linalg.norm(b, axis=-1) + 1e-8), -1, 1))).mean()), 2)
    rows.append(row)
    print(json.dumps(row))
    base = f.replace('_2k.jpg', '')
    to8(lo).resize((crop * 2, crop * 2), Image.NEAREST).save(f'{out}/{base}_1_small_nearest.png')
    to8(res['bicubic']).save(f'{out}/{base}_2_bicubic.png')
    to8(res.get('ai_wdn_bp', res.get('ai_x4v3_bp'))).save(f'{out}/{base}_3_ai.png')
    to8(real).save(f'{out}/{base}_4_real2048.png')
json.dump(rows, open(f'{out}/metrics.json', 'w'), indent=1)
