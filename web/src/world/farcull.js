// Things that are not built by chunk (landmarks, activity markers, postcards, the rental
// cars at their stations) are left out of the picture beyond the reach the camera used to
// have (1.6 times the draw distance). The camera itself now sees 16 km, for the far ring
// (world/farring.js), and without this every marker and landmark of the whole land in
// front of the camera would be a draw call.
//
// It works by layer, not by `visible`: the game shows and hides these things itself (a
// marker during a race, a postcard once found), and a mesh off layer 0 is simply not
// drawn by the camera or the shadow light, whatever its `visible` says. A few times a
// second, a few hundred objects: nothing to notice.

const _c = { x: 0, y: 0, z: 0 };

export class FarCull {
    constructor() {
        this.groups = [];       // Object3D whose children are judged one by one
        this.lists = [];        // functions returning a list of Object3D (the vehicles)
        this.wait = 0;
        this.culled = 0;
    }

    watch(group) { if (group && !this.groups.includes(group)) this.groups.push(group); }
    watchList(fn) { this.lists.push(fn); }

    // limit: metres; keep: an object never left out (the player's vehicle).
    update(camPos, limit, keep) {
        // (the player's vehicle is never judged; one left out while parked far away is put
        // back at once, or a plane taken from a distant airfield would fly on unseen)
        if (keep && keep.isObject3D && keep.userData.farOff) this.show(keep);
        if (--this.wait > 0) return;
        this.wait = 12;
        this.culled = 0;
        this.pass = (this.pass || 0) + 1;
        for (const g of this.groups) for (const o of g.children) this.judge(o, camPos, limit);
        for (const fn of this.lists) {
            const list = fn();
            if (list) for (const v of list) { const o = v.group || v; if (o && o !== keep && o.isObject3D) this.judge(o, camPos, limit); }
        }
    }

    show(o) {
        o.userData.farOff = false;
        o.traverse((m) => { if (m.isMesh || m.isLine || m.isPoints || m.isSprite) m.layers.enable(0); });
    }

    judge(o, camPos, limit) {
        // the object's middle and size, measured once from its meshes (relative to it)
        let r = o.userData.farR;
        if (r === undefined) {
            r = 0;
            let n = 0; _c.x = _c.y = _c.z = 0;
            o.updateMatrixWorld(true);
            const px = o.matrixWorld.elements[12], py = o.matrixWorld.elements[13], pz = o.matrixWorld.elements[14];
            const pts = [];
            o.traverse((m) => {
                if (!m.geometry) return;
                // (an instanced mesh: the sphere round all its copies)
                if (m.isInstancedMesh) { if (!m.boundingSphere) m.computeBoundingSphere(); } else if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
                const s = m.isInstancedMesh ? m.boundingSphere : m.geometry.boundingSphere, e = m.matrixWorld.elements;
                if (!s) return;
                const sc = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
                const x = e[0] * s.center.x + e[4] * s.center.y + e[8] * s.center.z + e[12];
                const y = e[1] * s.center.x + e[5] * s.center.y + e[9] * s.center.z + e[13];
                const z = e[2] * s.center.x + e[6] * s.center.y + e[10] * s.center.z + e[14];
                pts.push(x, y, z, s.radius * sc);
                _c.x += x; _c.y += y; _c.z += z; n++;
            });
            if (n) { _c.x /= n; _c.y /= n; _c.z /= n; }
            for (let k = 0; k < pts.length; k += 4) r = Math.max(r, Math.hypot(pts[k] - _c.x, pts[k + 1] - _c.y, pts[k + 2] - _c.z) + pts[k + 3]);
            if (!n) return;         // (nothing in it yet: measured when there is)
            o.userData.farR = r;
            o.userData.farO = [_c.x - px, _c.y - py, _c.z - pz];
        }
        const e = o.matrixWorld.elements, off = o.userData.farO;
        const d = Math.hypot(e[12] + off[0] - camPos.x, e[14] + off[2] - camPos.z) - r;
        const far = d > limit;
        if (far) this.culled++;
        if (far === !!o.userData.farOff && !far) return;
        // (r15 polish: one already left out is gone over again only every eighth pass, about every 1.6 s: the parts
        // that may have been added since are found then. Going over every far object's parts every pass was up to
        // 10 ms a pass with many far objects)
        if (far && o.userData.farOff && (this.pass & 7) !== 0) return;
        o.userData.farOff = far;
        // (every pass for a culled object: parts may have been added since)
        o.traverse((m) => { if (m.isMesh || m.isLine || m.isPoints || m.isSprite) { if (far) m.layers.disable(0); else m.layers.enable(0); } });
    }
}
