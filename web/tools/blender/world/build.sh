#!/bin/sh
# Regenerates web/models/world/*.glb from the Blender scripts in this folder.
#   BPY=/tmp/bpyenv/bin/python sh web/tools/blender/world/build.sh
# (bpy from PyPI: uv venv -p 3.11 /tmp/bpyenv && /tmp/bpyenv/bin/python -m pip install bpy)
set -e
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../../../models/world"
tmp=${TMPDIR:-/tmp}/sbs-world-models
BPY=${BPY:-/tmp/bpyenv/bin/python}
mkdir -p "$out" "$tmp"
for m in street trees; do
    [ -f "$here/$m.py" ] || continue
    "$BPY" "$here/$m.py" -- "$tmp/$m.glb" | grep -v '^[0-9:.]* | INFO' || true
    node "$here/pack.mjs" "$tmp/$m.glb" "$out/$m.glb"
done
