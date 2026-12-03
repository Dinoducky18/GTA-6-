# Held-out comparison of checkpoints: PSNR and detail (gradient energy vs the real 2048 px) on colour maps.
#   python3 -I evalft.py <dir of 2k jpgs> <crop> name=file.pt|file.pth ...
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from srref import load, net2x, run
src, crop = sys.argv[1], int(sys.argv[2])
nets = {}
for a in sys.argv[3:]:
    k, f = a.split('=', 1)
    if f.endswith('.pt'):
        import torch; nets[k] = torch.load(f, weights_only=False)['layers']
    else: nets[k] = net2x(load(f))
def psnr(a, b): return 10 * np.log10(1 / np.mean((a - b) ** 2))
def sharp(a): y = a @ np.array([0.299, 0.587, 0.114]); return np.mean(np.abs(np.diff(y, axis=0))) + np.mean(np.abs(np.diff(y, axis=1)))
def bp(up, lo):
    H, W = lo.shape[:2]; d = up.reshape(H, 2, W, 2, 3).mean((1, 3)) - lo
    di = np.stack([np.asarray(Image.fromarray(d[..., c].astype(np.float32), 'F').resize((W * 2, H * 2), Image.BILINEAR)) for c in range(3)], -1)
    return up - di
tot = {}
for f in sorted(os.listdir(src)):
    if '_diff_2k' not in f: continue
    big = Image.open(os.path.join(src, f)).convert('RGB').resize((2048, 2048), Image.LANCZOS)
    small = big.resize((1024, 1024), Image.BOX)
    x0 = 512 - crop // 2; m = 16
    real = np.asarray(big, np.float32)[2 * x0:2 * (x0 + crop), 2 * x0:2 * (x0 + crop)] / 255
    lo = np.asarray(small, np.float32) / 255
    res = {'bicubic': np.asarray(small.resize((2048, 2048), Image.BICUBIC), np.float32)[2 * x0:2 * (x0 + crop), 2 * x0:2 * (x0 + crop)] / 255}
    for k, L in nets.items():
        up = run(L, lo[x0 - m:x0 + crop + m, x0 - m:x0 + crop + m], wrap=False)[2 * m:-2 * m, 2 * m:-2 * m]
        res[k] = bp(up, lo[x0:x0 + crop, x0:x0 + crop])
    line = f[:22].ljust(22)
    for k, v in res.items():
        p, s = psnr(np.clip(v, 0, 1), real), sharp(np.clip(v, 0, 1)) / sharp(real)
        t = tot.setdefault(k, [0, 0, 0]); t[0] += p; t[1] += s; t[2] += 1
        line += f' {k}:{p:.2f}/{s:.2f}'
    print(line, flush=True)
print('MEAN', ' '.join(f'{k}:{t[0]/t[2]:.2f}dB/{t[1]/t[2]:.3f}' for k, t in tot.items()))
