# The grey pictures the Blender scripts leave in their scratch folder, as small WebP files in
# web/models/people/ (run with the system Python, which has Pillow):
#   python3 -I web/tools/blender/people/to_webp.py
import os, sys, glob
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'models', 'people'))
TMP = os.environ.get('NH_BLENDER_TMP', '/tmp/nh_people_blender')
Q = {'detail_skin_ao': 82, 'detail_far': 85}
for f in sorted(glob.glob(os.path.join(TMP, 'detail_*.png'))):
    name = os.path.basename(f)[:-4]
    im = Image.open(f)
    im = im.convert('RGBA' if name == 'detail_far' else 'L')
    if name != 'detail_far':
        im = im.convert('RGB')
    out = os.path.join(OUT, name + '.webp')
    im.save(out, 'WEBP', quality=Q.get(name, 72), method=6)
    print(f'{name}.webp {os.path.getsize(out) // 1024} KB')
