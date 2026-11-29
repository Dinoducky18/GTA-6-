// sbs-mini: the edge of the Mini edition's map (core/edition.js). The island has the sea all round it; a boat, an
// aircraft or a swimmer that goes on past MINI_EDGE is held there (the speed outwards taken away) and told why.
// Only installed in the Mini edition (game.js); nothing is made per frame.

import { MINI_BOUNDS } from '../core/edition.js';

// (a little inside the planned land, WORLD in world/plan.js, so that nobody reaches the end of the terrain)
export const MINI_EDGE = { x0: MINI_BOUNDS.x0 - 350, x1: MINI_BOUNDS.x1 + 350, z0: MINI_BOUNDS.z0 - 350, z1: MINI_BOUNDS.z1 + 350 };

export function installMiniEdge(game) {
    let told = -1e9;
    const hold = (o) => {
        if (!o || !o.pos) return false;
        const p = o.pos, v = o.vel;
        let out = false;
        if (p.x < MINI_EDGE.x0) { p.x = MINI_EDGE.x0; if (v && v.x < 0) v.x = 0; out = true; }
        if (p.x > MINI_EDGE.x1) { p.x = MINI_EDGE.x1; if (v && v.x > 0) v.x = 0; out = true; }
        if (p.z < MINI_EDGE.z0) { p.z = MINI_EDGE.z0; if (v && v.z < 0) v.z = 0; out = true; }
        if (p.z > MINI_EDGE.z1) { p.z = MINI_EDGE.z1; if (v && v.z > 0) v.z = 0; out = true; }
        if (out && o.group && o.group.position) o.group.position.x = p.x, o.group.position.z = p.z;
        return out;
    };
    const edge = {
        perfName: 'mini edge',
        held: 0,
        update() {
            const g = game;
            const o = g.mode === 'drive' ? g.vehicle : g.player;
            if (hold(o)) {
                this.held++;
                if (g.realTime - told > 8 && g.ui) { told = g.realTime; g.ui.message('The edge of the map: the Mini edition is the island alone', 3); }
            }
        },
    };
    game.miniEdge = edge;
    game.systems.push(edge);
    return edge;
}
