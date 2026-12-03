# The HD edition's colour sources for the AI enhancer (node web/build.mjs --hd --hd-ai): each texture set's colour map
# at 1024 px from its 2K original (Lanczos), WebP quality 90 (clean enough for the network: no block artefacts, unlike
# the full build's ETC1S files), written to web/assets/aisrc/<id>_col.webp.
#   python3 -I make_aisrc.py <dir of the 2K originals (<id>_diff_2k.jpg / <id>_2K_Color.jpg)> <web/assets/aisrc> [quality]
# Sets marked gray in the build's asset index get the same treatment as there (convert_images.py op_set): every
# channel's average moved to mid grey (the game tints them).
import sys, os, json
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
q = int(sys.argv[3]) if len(sys.argv) > 3 else 90
ixf = sys.argv[4] if len(sys.argv) > 4 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'full', 'index.json')
ix = json.load(open(ixf))
gray = {t['id'] for t in ix['textures'] if t.get('gray')}
want = {t['id'] for t in ix['textures'] if t['res'] < 2048}       # (2048 px sets need no AI copy)
def mean_rgb(im):
    px = list(im.convert('RGB').resize((32, 32), Image.BOX).getdata()); n = len(px)
    return [sum(p[i] for p in px) / n for i in range(3)]
os.makedirs(out, exist_ok=True)
tot = n = 0
for f in sorted(os.listdir(src)):
    if '_diff_2k' in f: sid = f.split('_diff_2k')[0]
    elif '_2K_Color' in f or '_2K-JPG_Color' in f: sid = f.split('_2K')[0]
    else: continue
    if sid not in want: continue
    im = Image.open(os.path.join(src, f)).convert('RGB')
    if im.size != (2048, 2048): im = im.resize((2048, 2048), Image.LANCZOS)
    p = os.path.join(out, f'{sid}_col.webp')
    small = im.resize((1024, 1024), Image.LANCZOS)
    if sid in gray:
        avg = mean_rgb(small)
        small = Image.merge('RGB', [c.point(lambda v, k=128.0 / max(a, 1.0): min(255, int(v * k + 0.5))) for c, a in zip(small.split(), avg)])
    small.save(p, 'WEBP', quality=q, method=6)
    tot += os.path.getsize(p); n += 1
print(f'{n} colour sources, {tot / 1048576:.1f} MB (WebP q{q})')
