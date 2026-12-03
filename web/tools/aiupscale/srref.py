# Reference (numpy) implementation of the texture super-resolution used by the game, for the
# quality measurements and for the browser tests' expected outputs. Not shipped.
#   SRVGGNetCompact (Real-ESRGAN, BSD-3-Clause): conv3x3 3->64, PReLU, N x (conv3x3 64->64, PReLU),
#   conv3x3 64->48, PixelShuffle(4), + nearest-upsampled input.
# The game runs it at 2x: the last conv's 16 sub-pixel outputs per colour are averaged in 2x2 groups,
# which is exactly "run at 4x, then box-filter down by 2" (the conv is linear), but 4x cheaper at the end.
import numpy as np, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from pth2bin import load

def net2x(sd, blend=None, alpha=1.0):
    # blend: a second checkpoint (Real-ESRGAN's "denoise strength": alpha*a + (1-alpha)*b)
    if 'params' in sd: sd = sd['params']
    if blend is not None and 'params' in blend: blend = blend['params']
    if blend is not None: sd = {k: alpha * sd[k] + (1 - alpha) * blend[k] for k in sd}
    keys = sorted({int(k.split('.')[1]) for k in sd}, key=int)
    layers = []
    i = 0
    while i < len(keys):
        k = keys[i]
        w, b = sd[f'body.{k}.weight'], sd[f'body.{k}.bias']
        a = sd.get(f'body.{keys[i+1]}.weight') if i + 1 < len(keys) and f'body.{keys[i+1]}.bias' not in sd else None
        layers.append([w, b, a]); i += 2 if a is not None else 1
    w, b, _ = layers[-1]
    # fold 4x -> 2x: channel c*16 + i*4 + j  ->  c*4 + (i//2)*2 + (j//2)
    w2 = np.zeros((12,) + w.shape[1:], np.float32); b2 = np.zeros(12, np.float32)
    for c in range(3):
        for i4 in range(4):
            for j4 in range(4):
                o = c * 4 + (i4 // 2) * 2 + (j4 // 2)
                w2[o] += w[c * 16 + i4 * 4 + j4] / 4; b2[o] += b[c * 16 + i4 * 4 + j4] / 4
    layers[-1] = [w2, b2, None]
    return layers

def conv3(x, w, b, wrap=True):
    # x: (C,H,W) float32; w: (O,C,3,3)
    C, H, W = x.shape
    xp = np.pad(x, ((0, 0), (1, 1), (1, 1)), mode='wrap' if wrap is True else 'constant' if wrap == 'zero' else 'edge')
    cols = np.empty((C * 9, H * W), np.float32)
    for dy in range(3):
        for dx in range(3):
            cols[(dy * 3 + dx)::9] = xp[:, dy:dy + H, dx:dx + W].reshape(C, -1)
    wm = w.reshape(w.shape[0], C, 9).reshape(w.shape[0], -1)   # (O, C*9) with index c*9 + dy*3+dx
    return (wm @ cols + b[:, None]).reshape(-1, H, W)

def run(layers, img, wrap=True):
    # img: (H,W,3) floats 0..1 (sRGB-encoded, as stored). Returns (2H,2W,3) floats, not clamped.
    x = img.transpose(2, 0, 1).astype(np.float32)
    h = x
    for w, b, a in layers:
        h = conv3(h, w, b, wrap)
        if a is not None: h = np.where(h >= 0, h, h * a[:, None, None])
    H, W = img.shape[:2]
    out = h.reshape(3, 2, 2, H, W).transpose(0, 3, 1, 4, 2).reshape(3, 2 * H, 2 * W)
    out += np.repeat(np.repeat(x, 2, 1), 2, 2)
    return out.transpose(1, 2, 0)
