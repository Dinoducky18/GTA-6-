// Round 29 (sbs-r29-mini720), the Mini edition: one shadow setting per material.
//
// three.js keeps, for each material, the "receives shadows" flag of the last object drawn with it; an object drawn with
// the same material but the other flag makes the renderer work out that material's program parameters and cache key
// again (WebGLRenderer setProgram: receiveShadow), which is a few hundredths of a millisecond and about 4 KB of garbage
// each time. In the Mini edition about six draws a frame did this (car bodies whose doors or far copies do not receive
// shadows, and instanced props that share a material across entries of both kinds): 24 KB of garbage a frame.
//
// The fix: a sweep over the scene, a few top-level objects a frame (nothing allocated), that notes every material used
// by an object that receives shadows and turns receiving on for the other objects drawn with that material. Objects
// that receive shadows look the same; the few that did not (doors, the farthest car copies) now take the sun's
// shadow like the rest of their car where the shadow reaches (it reaches 45 m in Mini, farther cars are not changed
// by it).

export class RecvShadowSweep {
    // budget: objects looked at a frame (a resumable walk of the whole scene graph: a big subtree is spread over frames)
    constructor(scene, budget = 200) {
        this.scene = scene; this.budget = budget; this.changed = 0; this.passes = 0;
        this.nodes = [scene]; this.idx = [0]; this.depth = 1;      // the walk's stack: an object and its next child (reused)
    }

    look(o) {
        if (!o.isMesh) return;
        const m = o.material;
        if (!m || Array.isArray(m)) return;
        // (a flag on the material itself: cheaper than a set lookup for every object)
        if (o.receiveShadow) { if (m.nhRecv !== true) m.nhRecv = true; }
        else if (m.nhRecv === true) { o.receiveShadow = true; this.changed++; }
    }

    frame() {
        let left = this.budget;
        const N = this.nodes, I = this.idx;
        while (left > 0) {
            if (this.depth === 0) { N[0] = this.scene; I[0] = 0; this.depth = 1; this.passes++; }
            const d = this.depth - 1, o = N[d], c = o.children;
            if (I[d] >= c.length) { N[d] = null; this.depth--; if (this.depth === 0) left = 0; continue; }
            const ch = c[I[d]++];
            this.look(ch); left--;
            if (ch.children.length) { N[this.depth] = ch; I[this.depth] = 0; this.depth++; }
        }
    }
}
