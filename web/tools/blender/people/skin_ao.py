# Ambient occlusion of the human base mesh in its own texture layout (the layout every skin
# texture, the tattoo layer and the skin shader use): ears, nostrils, eye sockets, the lips'
# line, between the fingers and toes, armpits, knuckles. The game multiplies it into each skin
# texture once while it loads (web/src/game/peoplemodels.js), so it costs nothing per frame.
#   /tmp/bpyenv/bin/python web/tools/blender/people/skin_ao.py
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

reset()
body, _ = base_body()
# a smoother surface for the rays (the bake is written into the base mesh's own layout)
mod = body.modifiers.new('sub', 'SUBSURF'); mod.levels = 1; mod.render_levels = 1
png = bake_ao(body, 1024, os.path.join(TMP, 'detail_skin_ao.png'), distance=0.9, samples=int(os.environ.get('NH_SAMPLES', '96')))
print('baked', png)
