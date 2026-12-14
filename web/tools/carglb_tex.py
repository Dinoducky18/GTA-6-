# Shrinks the pictures of a car model to 64 x 64 RGBA (raw bytes) for carglb_slim.mjs,
# which samples them to colour the vertices. Arguments: pairs of <picture file> <output file>.
# The pictures are only decoded (Pillow); nothing in them is run.
import sys
from PIL import Image

Image.MAX_IMAGE_PIXELS = 64 * 1024 * 1024
a = sys.argv[1:]
for i in range(0, len(a) - 1, 2):
    try:
        im = Image.open(a[i])
        im.draft('RGB', (256, 256))
        im = im.convert('RGBA').resize((64, 64), Image.BOX)
        # the picture's rows from the top, as glTF's uv (v = 0 at the top) wants them
        open(a[i + 1], 'wb').write(im.tobytes())
    except Exception as e:  # a picture that cannot be read leaves its material's flat colour
        sys.stderr.write('picture %s: %s\n' % (a[i], e))
