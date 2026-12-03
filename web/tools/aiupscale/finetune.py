# Fine-tunes the compact super-resolution network for 2x on photographed surface textures (CC0, Poly Haven /
# ambientCG, the same kind the game uses), starting from Real-ESRGAN's realesr-general-wdn-x4v3 weights (BSD-3-Clause)
# folded to 2x (see srref.py). Needs torch (CPU is enough: a few thousand small steps).
#   python3 -I finetune.py <dir of 2k jpgs> <wdn.pth> <out.pt> [steps] [held-out ids, comma separated]
import sys, os, time, random, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from srref import load, net2x

src, wpath, out = sys.argv[1:4]
steps = int(sys.argv[4]) if len(sys.argv) > 4 else 3000
held = set((sys.argv[5] if len(sys.argv) > 5 else '').split(','))
torch.set_num_threads(int(os.environ.get('THREADS', '3')))
random.seed(1); torch.manual_seed(1)

class Net(nn.Module):
    def __init__(s, layers):
        super().__init__()
        s.convs = nn.ModuleList(); s.acts = nn.ModuleList()
        for w, b, a in layers:
            c = nn.Conv2d(w.shape[1], w.shape[0], 3, padding=1, padding_mode='circular')
            c.weight.data = torch.tensor(w); c.bias.data = torch.tensor(b); s.convs.append(c)
            if a is not None:
                p = nn.PReLU(len(a)); p.weight.data = torch.tensor(a); s.acts.append(p)
    def forward(s, x):
        h = x
        for i, c in enumerate(s.convs):
            h = c(h)
            if i < len(s.acts): h = s.acts[i](h)
        return F.pixel_shuffle(h, 2) + F.interpolate(x, scale_factor=2, mode='nearest')

def layers_of(net):
    L = []
    for i, c in enumerate(net.convs):
        L.append([c.weight.data.numpy().copy(), c.bias.data.numpy().copy(), net.acts[i].weight.data.numpy().copy() if i < len(net.acts) else None])
    return L

if __name__ == '__main__':
    imgs = []
    for f in sorted(os.listdir(src)):
        if not f.endswith('.jpg') or any(h and f.startswith(h + '_') for h in held): continue
        im = Image.open(os.path.join(src, f)).convert('RGB')
        if im.size != (2048, 2048): im = im.resize((2048, 2048), Image.LANCZOS)
        imgs.append(np.asarray(im))
    print(f'{len(imgs)} training pictures', flush=True)
    net = Net(net2x(load(wpath)))
    opt = torch.optim.Adam(net.parameters(), lr=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps, 1e-6)
    B, P = 12, 96
    t0 = time.time(); acc = 0
    for step in range(1, steps + 1):
        hr = []
        for _ in range(B):
            im = random.choice(imgs)
            y, x = random.randrange(0, 2048 - P, 2), random.randrange(0, 2048 - P, 2)
            p = im[y:y + P, x:x + P]
            k = random.randrange(4); p = np.rot90(p, k)
            if random.random() < 0.5: p = p[:, ::-1]
            hr.append(p.astype(np.float32) / 255)
        hr = torch.tensor(np.stack(hr)).permute(0, 3, 1, 2)
        # what a smaller set holds: box (mip-like) or antialiased bicubic downsampling, sometimes a little noise
        lr = F.avg_pool2d(hr, 2) if random.random() < 0.5 else F.interpolate(hr, scale_factor=0.5, mode='bicubic', antialias=True).clamp(0, 1)
        if random.random() < 0.3: lr = (lr + torch.randn_like(lr) * 0.004).clamp(0, 1)
        sr = net(lr)
        m = 4   # (the border of a patch has no context: left out of the loss)
        d = (sr - hr)[..., m:-m, m:-m]
        gx = lambda t: t[..., :, 1:] - t[..., :, :-1]
        gy = lambda t: t[..., 1:, :] - t[..., :-1, :]
        loss = d.abs().mean() + 0.5 * ((gx(sr) - gx(hr))[..., m:-m, m:-m].abs().mean() + (gy(sr) - gy(hr))[..., m:-m, m:-m].abs().mean())
        opt.zero_grad(); loss.backward(); opt.step(); sched.step()
        acc += loss.item()
        if step % 50 == 0:
            print(f'step {step} loss {acc / 50:.5f} {time.time() - t0:.0f}s', flush=True); acc = 0
        if step % 250 == 0 or step == steps:
            torch.save({'layers': layers_of(net)}, out)
