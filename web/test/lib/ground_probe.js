// The page side of web/test/cars_ground.mjs: what is put into the game's page to measure how a
// vehicle stands on the ground. Plain source text (the test sends it with page.evaluate), kept
// apart so that other tests can use the same probe. It defines window.__G:
//
//   G.measure(v)     one vehicle now: roll and pitch against the ground plane under its wheels (degrees,
//                    roll + = the right side lower, pitch + = nose up), the lowest point of the body above the
//                    ground (m, negative = under it), how deep each tyre's lowest point is under the ground
//                    (m, + = in it), and the same for the surface the player sees (G.seen, a ray cast on the
//                    road and terrain meshes) where `visible` is asked for
//   G.plane(x, z, yaw, hl, hw, y)   the ground under a footprint at four points: { n, h, lean }
//   G.seen(x, z, y)  the height of the drawn road or terrain under (x, z), by ray
//
// Nothing here makes garbage a frame once G.measure is given its scratch (the test runs it a few
// hundred times, not every frame of the game).

(function () {
    const g = window.__NH;
    const V3 = g.camera.position.constructor;
    const G = window.__G = {};
    const D = 180 / Math.PI;

    // ---- the ground as the simulation has it, and as it is drawn
    G.ground = (x, z, y) => g.world.groundAt(x, z, y === undefined ? 1e9 : y);

    // The drawn surface: a ray straight down through the triangles of the land's own meshes (terrain chunks, road
    // strips, ground patches: whatever the world's chunks hold, not vehicles, people or props). The highest hit under
    // y + 1.5 is what a player sees under a wheel. NaN where nothing is drawn.
    let targets = null, targetsAt = -1e9;
    G.seenTargets = () => {
        if (targets && g.stats.frames - targetsAt < 90) return targets;
        targets = []; targetsAt = g.stats.frames;
        const city = g.world.city;
        const seen = new Set();
        const take = (o) => {
            if (!o || seen.has(o)) return;
            seen.add(o);
            // (only what is drawn: a mesh, and every group above it, that is visible; the terrain keeps coarse versions of its chunks that are hidden)
            o.traverse((m) => { if (!m.isMesh || m.isInstancedMesh || !m.geometry || !m.geometry.attributes.position) return; for (let q = m; q; q = q.parent) if (q.visible === false) return; targets.push(m); });
        };
        if (city && city.live) for (const ch of city.live.values()) for (const k of Object.keys(ch)) { const o = ch[k]; if (o && o.isObject3D) take(o); else if (Array.isArray(o)) o.forEach((q) => q && q.isObject3D && take(q)); }
        if (city && city.terrain) { for (const k of Object.keys(city.terrain)) { const o = city.terrain[k]; if (o && o.isObject3D) take(o); } }
        for (const m of targets) { m.updateWorldMatrix(true, false); if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); }
        return targets;
    };
    const _bb = [0, 0, 0, 0];
    G.seen = (x, z, y) => {
        const top = (y === undefined ? 1e9 : y) + 1.5;
        let best = NaN;
        for (const m of G.seenTargets()) {
            const bb = m.geometry.boundingBox, me = m.matrixWorld.elements;
            // (these meshes are placed by translation and scale only)
            const x0 = bb.min.x * me[0] + me[12], x1 = bb.max.x * me[0] + me[12], z0 = bb.min.z * me[10] + me[14], z1 = bb.max.z * me[10] + me[14];
            if (x < Math.min(x0, x1) - 0.01 || x > Math.max(x0, x1) + 0.01 || z < Math.min(z0, z1) - 0.01 || z > Math.max(z0, z1) + 0.01) continue;
            const pos = m.geometry.attributes.position.array, idx = m.geometry.index ? m.geometry.index.array : null;
            const nT = idx ? idx.length / 3 : pos.length / 9;
            for (let t = 0; t < nT; t++) {
                const i0 = idx ? idx[t * 3] : t * 3, i1 = idx ? idx[t * 3 + 1] : t * 3 + 1, i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
                const ax = pos[i0 * 3] * me[0] + me[12], az = pos[i0 * 3 + 2] * me[10] + me[14], ay = pos[i0 * 3 + 1] * me[5] + me[13];
                const bx = pos[i1 * 3] * me[0] + me[12], bz = pos[i1 * 3 + 2] * me[10] + me[14], by = pos[i1 * 3 + 1] * me[5] + me[13];
                const cx = pos[i2 * 3] * me[0] + me[12], cz = pos[i2 * 3 + 2] * me[10] + me[14], cy = pos[i2 * 3 + 1] * me[5] + me[13];
                const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
                if (Math.abs(d) < 1e-9) continue;
                const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
                if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
                const h = l1 * ay + l2 * by + l3 * cy;
                if (h <= top && (best !== best || h > best)) { best = h; G.lastMesh = m; }
            }
        }
        return best;
    };
    void _bb;

    // ---- the plane of the ground under a footprint (four corners, as the game's fixed code samples them)
    const sx = [1, -1, 1, -1], sz = [1, 1, -1, -1];
    G.plane = (x, z, yaw, hl, hw, y, out) => {
        out = out || { nx: 0, ny: 1, nz: 0, h: 0, lean: 0, hs: [0, 0, 0, 0] };
        const c = Math.cos(yaw), s = Math.sin(yaw);
        let hsum = 0;
        for (let k = 0; k < 4; k++) {
            // (car frame: +x left, +z forward; yaw turns about y with forward = (sin yaw, cos yaw))
            const lx = sx[k] * hw, lz = sz[k] * hl;
            const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
            out.hs[k] = G.ground(wx, wz, y === undefined ? 1e9 : y);
            hsum += out.hs[k];
        }
        out.h = hsum / 4;
        // plane through the four heights: slope along the car (front minus rear) and across (left minus right)
        const dz = ((out.hs[0] + out.hs[1]) - (out.hs[2] + out.hs[3])) / 2 / (2 * hl);
        const dx = ((out.hs[0] + out.hs[2]) - (out.hs[1] + out.hs[3])) / 2 / (2 * hw);
        out.pitchSlope = dz; out.rollSlope = dx;
        return out;
    };

    // ---- one vehicle
    const _v3 = new V3();
    const bodyMeshes = new WeakMap();
    // the meshes whose lowest vertices matter: the body, its panels and glass, bumpers (not wheels, not the springs)
    function meshesOf(v) {
        let list = bodyMeshes.get(v);
        if (list) return list;
        list = [];
        const skip = new Set();
        for (const w of v.wheelMeshes || []) { skip.add(w.pivot); if (w.sus) skip.add(w.sus); }
        for (const w of v.extraWheelMeshes || []) skip.add(w.pivot);
        const walk = (o) => {
            if (skip.has(o) || !o.visible) return;
            if (o.isMesh && !o.isInstancedMesh && o.geometry && o.geometry.attributes.position && !o.userData.isWheel && !(o.material && o.material.transparent && o.name === 'shadow')) list.push(o);
            for (const c of o.children) walk(c);
        };
        walk(v.group);
        bodyMeshes.set(v, list);
        return list;
    }
    G.forgetMeshes = (v) => bodyMeshes.delete(v);

    G.measure = (v, opt = {}) => {
        const grp = v.group;
        grp.updateMatrixWorld(true);
        const m = grp.matrixWorld.elements;
        // body axes in the world: x left, y up, z forward
        const lx = m[0], ly = m[1], lz = m[2], ux = m[4], uy = m[5], uz = m[6], fx = m[8], fy = m[9], fz = m[10];
        const ll = Math.hypot(lx, ly, lz) || 1, ul = Math.hypot(ux, uy, uz) || 1, fl = Math.hypot(fx, fy, fz) || 1;
        // the wheels: where each one's centre is and how far the tyre's lowest point is under the ground
        const wheels = v.wheelMeshes || [];
        let lw = 0; for (const w of wheels) if (w.lift > lw) lw = w.lift;
        const out = { liftBody: v._gbLift || 0, liftWheel: lw, roll: 0, pitch: 0, low: 1e9, lowAt: '', tyre: [], tyreMax: -1e9, wheelsOn: 0, hs: [], y: grp.position.y };
        const wp = [];
        for (let i = 0; i < wheels.length; i++) {
            wheels[i].pivot.getWorldPosition(_v3);
            const r = (v.model && v.model.wheels && v.model.wheels[i] ? v.model.wheels[i].r : (v.spec ? v.spec.wr : 0.33));
            const h = G.ground(_v3.x, _v3.z, _v3.y + 1);
            // how far the tyre's round lower half is in the ground: the circle in the vertical plane along the car, seven points
            // from 45 degrees behind the bottom to 45 degrees ahead, each against the ground under it
            let sink = -1e9;
            for (let a = -45; a <= 45; a += 15) {
                const sa = Math.sin(a / D), ca = Math.cos(a / D);
                const hf = Math.hypot(fx, fz) || 1, px = _v3.x + fx / hf * sa * r, pz = _v3.z + fz / hf * sa * r, py = _v3.y - ca * r;
                const gh = G.ground(px, pz, py + 1);
                if (gh - py > sink) sink = gh - py;
            }
            out.tyre.push(sink); out.hs.push(h);
            if (sink > out.tyreMax) out.tyreMax = sink;
            wp.push([_v3.x, h, _v3.z]);
        }
        // the plane through the four wheel contact heights: its normal in body axes gives roll and pitch of the body against it
        if (wp.length >= 4) {
            // wheels: 0 rear right, 1 rear left, 2 front right, 3 front left
            const a = wp[3], b = wp[2], c = wp[1], d = wp[0];       // front left, front right, rear left, rear right
            // two diagonals
            const ax = a[0] - d[0], ay = a[1] - d[1], az = a[2] - d[2], bx = b[0] - c[0], by = b[1] - c[1], bz = b[2] - c[2];
            let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
            if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
            const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
            const nL = (nx * lx + ny * ly + nz * lz) / ll, nU = (nx * ux + ny * uy + nz * uz) / ul, nF = (nx * fx + ny * fy + nz * fz) / fl;
            out.roll = Math.atan2(nL, nU) * D;
            out.pitch = Math.atan2(nF, nU) * D;
            out.slopeAcross = Math.atan2(((d[1] + b[1]) - (c[1] + a[1])) / 2, 1) * D;
        }
        if (opt.body !== false) {
            // lowest point of the body, in height over the ground below that point
            const list = meshesOf(v), stride = opt.stride || 3;
            for (const mesh of list) {
                mesh.updateWorldMatrix(true, false);
                const me = mesh.matrixWorld.elements, pos = mesh.geometry.attributes.position, arr = pos.array, n = pos.count;
                for (let i = 0; i < n; i += stride) {
                    const X = arr[i * 3], Y = arr[i * 3 + 1], Z = arr[i * 3 + 2];
                    const wy = me[1] * X + me[5] * Y + me[9] * Z + me[13];
                    const wx = me[0] * X + me[4] * Y + me[8] * Z + me[12], wz = me[2] * X + me[6] * Y + me[10] * Z + me[14];
                    const h = G.ground(wx, wz, wy + 1.2);
                    const over = wy - h;
                    if (over < out.low) { out.low = over; out.lowAt = mesh === v.body ? 'body' : (mesh.parent && mesh.parent.name) || mesh.name || 'part'; out.lowXYZ = [X, Y, Z]; out.lowW = [wx, wy, wz]; }
                }
            }
        }
        return out;
    };
})();
