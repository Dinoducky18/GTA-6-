# Which 1024 px source is best for the network: a clean picture, the full build's KTX2 colour file (ETC1S or UASTC, as
# shipped) or the HD edition's WebP q90 source (make_aisrc.py)? PSNR and detail against the real 2048 px photo.
#   python3 -I evalsrc.py <2k jpg dir> <dir of .rgba from ktx2rgba.mjs> <aisrc dir> <ft.pt> <crop> <out dir for crops>
import sys, os, numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from srref import run
src, rgbadir, aisrc, ftp, crop, outdir = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]), sys.argv[6]
aisrc2 = sys.argv[7] if len(sys.argv) > 7 else None
import json
ix = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'full', 'index.json')))
gray = {t['id'] for t in ix['textures'] if t.get('gray')}
def gray_op(im, ref):
    px = np.asarray(ref.convert('RGB').resize((32, 32), Image.BOX), np.float64).reshape(-1, 3).mean(0)
    a = np.asarray(im, np.float64) * (128.0 / np.maximum(px, 1.0))
    return Image.fromarray(np.clip(np.floor(a + 0.5), 0, 255).astype(np.uint8))
os.makedirs(outdir, exist_ok=True)
L = torch.load(ftp, weights_only=False)['layers']
def psnr(a, b): return 10 * np.log10(1 / np.mean((a - b) ** 2))
def sharp(a): y = a @ np.array([0.299, 0.587, 0.114]); return np.mean(np.abs(np.diff(y, axis=0))) + np.mean(np.abs(np.diff(y, axis=1)))
def bp(up, lo):
    H, W = lo.shape[:2]; d = up.reshape(H, 2, W, 2, 3).mean((1, 3)) - lo
    return up - np.stack([np.asarray(Image.fromarray(d[..., c].astype(np.float32), 'F').resize((W * 2, H * 2), Image.BILINEAR)) for c in range(3)], -1)
def to8(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
tot = {}
for f in sorted(os.listdir(rgbadir)):
    sid = f[:-5]
    big = Image.open(os.path.join(src, sid + '_diff_2k.jpg')).convert('RGB').resize((2048, 2048), Image.LANCZOS)
    if sid in gray: big = gray_op(big, big.resize((1024, 1024), Image.LANCZOS))
    raw = open(os.path.join(rgbadir, f), 'rb').read(); w = int.from_bytes(raw[:4], 'little')
    ins = {'clean': np.asarray(big.resize((1024, 1024), Image.LANCZOS), np.float32) / 255,
           'shipped_ktx2': np.frombuffer(raw[8:], np.uint8).reshape(w, w, 4)[..., :3].astype(np.float32) / 255,
           'webp90': np.asarray(Image.open(os.path.join(aisrc, sid + '_col.webp')).convert('RGB'), np.float32) / 255}
    if aisrc2: ins['webp95'] = np.asarray(Image.open(os.path.join(aisrc2, sid + '_col.webp')).convert('RGB'), np.float32) / 255
    x0, m = 512 - crop // 2, 16
    real = np.asarray(big, np.float32)[2 * x0:2 * (x0 + crop), 2 * x0:2 * (x0 + crop)] / 255
    line = sid[:22].ljust(22)
    for k, lo in ins.items():
        bic = np.asarray(to8(lo).resize((2048, 2048), Image.BICUBIC), np.float32)[2 * x0:2 * (x0 + crop), 2 * x0:2 * (x0 + crop)] / 255
        up = bp(run(L, lo[x0 - m:x0 + crop + m, x0 - m:x0 + crop + m], wrap=False)[2 * m:-2 * m, 2 * m:-2 * m], lo[x0:x0 + crop, x0:x0 + crop])
        for meth, v in (('bicubic', bic), ('ai', up)):
            p, s = psnr(np.clip(v, 0, 1), real), sharp(np.clip(v, 0, 1)) / sharp(real)
            t = tot.setdefault(f'{k}/{meth}', [0, 0, 0]); t[0] += p; t[1] += s; t[2] += 1
            line += f' {k}/{meth}:{p:.2f}/{s:.2f}'
        if k == 'shipped_ktx2': to8(up).save(f'{outdir}/{sid}_ai_from_shipped.png')
        if k == 'webp90': to8(up).save(f'{outdir}/{sid}_ai_from_webp90.png')
    print(line, flush=True)
print('MEAN ' + ' '.join(f'{k}:{t[0]/t[2]:.2f}dB/{t[1]/t[2]:.3f}' for k, t in tot.items()))
