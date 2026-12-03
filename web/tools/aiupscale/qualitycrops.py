# Side-by-side crops and figures for the report: 1024 px original (shown enlarged), bicubic 2x, the game's AI 2x
# (weights file, colour lock), the real 2048 px photo. Held-out colour maps (not used in fine-tuning).
#   python3 -I qualitycrops.py <2k jpg dir> <weights.srw> <out dir> [crop]
import sys, os, json, struct, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
from srref import conv3
src, wfile, out = sys.argv[1:4]; crop = int(sys.argv[4]) if len(sys.argv) > 4 else 192
buf = open(wfile, 'rb').read(); n = struct.unpack('<I', buf[4:8])[0]; meta = json.loads(buf[8:8 + n]); off = (8 + n + 3) & ~3
h16 = np.frombuffer(buf[off:], np.float16).astype(np.float32); layers = []; k = 0
for L in meta['layers']:
    w = h16[k:k + L['o'] * L['c'] * 9].reshape(L['o'], L['c'], 3, 3); k += w.size
    b = h16[k:k + L['o']]; k += L['o']; a = None
    if L['prelu']: a = h16[k:k + L['o']]; k += L['o']
    layers.append((w, b, a))
def net(img):
    x = img.transpose(2, 0, 1); h = x
    for w, b, a in layers:
        h = conv3(h, w, b, 'zero')
        if a is not None: h = np.where(h >= 0, h, h * a[:, None, None])
    H, W = img.shape[:2]
    return (h.reshape(3, 2, 2, H, W).transpose(0, 3, 1, 4, 2).reshape(3, 2 * H, 2 * W) + np.repeat(np.repeat(x, 2, 1), 2, 2)).transpose(1, 2, 0)
def bp(up, lo):
    H, W = lo.shape[:2]; d = up.reshape(H, 2, W, 2, 3).mean((1, 3)) - lo
    return up - np.stack([np.asarray(Image.fromarray(d[..., c].astype(np.float32), 'F').resize((W * 2, H * 2), Image.BILINEAR)) for c in range(3)], -1)
def psnr(a, b): return float(10 * np.log10(1 / np.mean((a - b) ** 2)))
def sharp(a): y = a @ np.array([0.299, 0.587, 0.114]); return float(np.mean(np.abs(np.diff(y, axis=0))) + np.mean(np.abs(np.diff(y, axis=1))))
def to8(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
os.makedirs(out, exist_ok=True); rows = []
for f in sorted(os.listdir(src)):
    if '_diff_2k' not in f: continue
    sid = f.split('_diff_2k')[0]
    big = Image.open(os.path.join(src, f)).convert('RGB').resize((2048, 2048), Image.LANCZOS)
    small = big.resize((1024, 1024), Image.LANCZOS)
    lo = np.asarray(small, np.float32) / 255; x0, m = 512 - crop // 2, 16
    real = np.asarray(big, np.float32)[2 * x0:2 * (x0 + crop), 2 * x0:2 * (x0 + crop)] / 255
    bic = np.asarray(small.resize((2048, 2048), Image.BICUBIC), np.float32)[2 * x0:2 * (x0 + crop), 2 * x0:2 * (x0 + crop)] / 255
    ai = np.clip(bp(net(lo[x0 - m:x0 + crop + m, x0 - m:x0 + crop + m])[2 * m:-2 * m, 2 * m:-2 * m], lo[x0:x0 + crop, x0:x0 + crop]), 0, 1)
    near = np.repeat(np.repeat(lo[x0:x0 + crop, x0:x0 + crop], 2, 0), 2, 1)
    r = {'set': sid, 'bicubic_psnr': round(psnr(bic, real), 2), 'ai_psnr': round(psnr(ai, real), 2), 'bicubic_detail': round(sharp(bic) / sharp(real), 3), 'ai_detail': round(sharp(ai) / sharp(real), 3), 'small_detail': round(sharp(near) / sharp(real), 3)}
    rows.append(r); print(json.dumps(r), flush=True)
    S = 2 * crop; sheet = Image.new('RGB', (4 * S + 30, S + 22), (5, 26, 83)); d = ImageDraw.Draw(sheet)
    for i, (lab, im) in enumerate((('1024 px original', near), ('bicubic 2x', bic), ('AI 2x', ai), ('real 2048 px', real))):
        sheet.paste(to8(im), (i * (S + 10), 22)); d.text((i * (S + 10) + 4, 5), lab, fill=(255, 200, 55))
    sheet.save(os.path.join(out, f'{sid}_compare.png'))
mean = {k: round(float(np.mean([r[k] for r in rows])), 3) for k in rows[0] if k != 'set'}
json.dump({'weights': meta['name'], 'crop': crop, 'rows': rows, 'mean': mean}, open(os.path.join(out, 'quality.json'), 'w'), indent=1)
print('MEAN', json.dumps(mean))
