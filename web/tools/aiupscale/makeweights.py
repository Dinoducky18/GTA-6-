# Writes the game's weights file (web/vendor/aiupscale/sr2x-tex.srw) from a fine-tuned checkpoint (finetune.py)
# or straight from a Real-ESRGAN SRVGGNetCompact .pth (folded to 2x), with a test picture and its expected output.
#   python3 -I makeweights.py <ft.pt | x.pth> <out.srw> <name>
# Format: 'SRW1', u32 json length, json (layers, licence, source), padding to 4 bytes, float16 data:
#   per layer weight (o, c, 3, 3), bias (o), PReLU slopes (o) if any; then the test input (16, 16, 3) and the
#   expected 12-channel output (16, 16, 12), zero padding at the borders.
import sys, os, json, struct, hashlib, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from srref import load, net2x, conv3

src, out, name = sys.argv[1:4]
if src.endswith('.pt'):
    import torch
    layers = torch.load(src, weights_only=False)['layers']
else:
    layers = net2x(load(src))
# the float16 weights are what the game runs: the expected output is computed from them
layers = [[w.astype(np.float16).astype(np.float32), b.astype(np.float16).astype(np.float32), None if a is None else a.astype(np.float16).astype(np.float32)] for w, b, a in layers]
rng = np.random.default_rng(7)
n = 16
yy, xx = np.mgrid[0:n, 0:n] / n
tin = np.stack([0.5 + 0.4 * np.sin(xx * 7 + yy * 3), 0.5 + 0.3 * np.cos(yy * 9), rng.random((n, n)) * 0.6 + 0.2], -1).astype(np.float16).astype(np.float32)
h = tin.transpose(2, 0, 1)
for w, b, a in layers:
    h = conv3(h, w, b, 'zero')
    if a is not None: h = np.where(h >= 0, h, h * a[:, None, None])
tout = h.transpose(1, 2, 0)   # (16, 16, 12)
meta = {'name': name, 'arch': 'SRVGGNetCompact (num_feat 64, num_conv %d), 2x' % (len(layers) - 2),
        'layers': [{'o': int(w.shape[0]), 'c': int(w.shape[1]), 'prelu': a is not None} for w, b, a in layers],
        'licence': 'BSD-3-Clause (Real-ESRGAN, Copyright (c) 2021 Xintao Wang); fine-tuning data CC0',
        'source': 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-general-wdn-x4v3.pth',
        'test': {'size': n}}
parts = []
for w, b, a in layers:
    parts += [w.ravel(), b.ravel()] + ([a.ravel()] if a is not None else [])
parts += [tin.ravel(), tout.ravel()]
data = np.concatenate(parts).astype(np.float16).tobytes()
js = json.dumps(meta).encode()
head = b'SRW1' + struct.pack('<I', len(js)) + js
head += b'\0' * ((4 - len(head) % 4) % 4)
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
open(out, 'wb').write(head + data)
print(out, len(head + data), 'bytes, sha256', hashlib.sha256(head + data).hexdigest()[:16], 'max |out|', float(np.abs(tout).max()))
