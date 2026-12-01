// Round 16 (graphics load): the order the opaque things are drawn in, for less overdraw.
//
// three.js draws the opaque objects of a pass sorted by material (fewer state changes), and only
// then by distance. Most of this game's world is a handful of instanced meshes that span the
// whole map (every building is one mesh, every kind of prop another), so their "distance" is the
// same and the material decides: the ground could be shaded first and then covered by the
// buildings standing on it. With a depth test, whatever is drawn first and nearest hides the
// rest from the pixel shader ("early depth rejection"): so the big occluders go first.
//
//   rank (object.userData.drawRank, default 0): the buildings -2, their kit -1, everything else 0,
//   the ground and the roads 1, the far silhouettes 2; then nearest first; then by material.
// The sky is drawn last of the opaque things (world/sky.js renderOrder) with the depth test, so it
// is only shaded where nothing stands. Transparent things keep three.js's own order (far first).

const rank = (o) => (o.userData && o.userData.drawRank) || 0;

function frontToBack(a, b) {
    if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
    if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
    const ra = rank(a.object), rb = rank(b.object);
    if (ra !== rb) return ra - rb;
    if (a.z !== b.z) return a.z - b.z;
    if (a.material.id !== b.material.id) return a.material.id - b.material.id;
    return a.id - b.id;
}

export function installDrawSort(renderer) {
    if (renderer && renderer.setOpaqueSort) renderer.setOpaqueSort(frontToBack);
}
