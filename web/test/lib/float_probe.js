// Page side of web/test/floating.mjs: everything placed in the world, read from what is drawn
// (the instance matrices the world fills, not the records it was made from), against what is
// under it. Installed with page.evaluate(src); then window.__FP.scan(opts) hands back rows.
//
// For each object: its base (the lowest point of its box as drawn) and the highest support
// under its footprint (the trunk / pole / the middle of the box and four points round it):
//   logic  the ground the game uses (world.groundAt: terrain, platforms, bridge decks, floors)
//          and the tops of the solid things under it (buildings, walls, kerbs: colliders)
//   drawn  the same with the terrain as it is drawn now (the detailed 4 m mesh, or the
//          coarse 16 m one where the detailed one is not up), off the roads
// gap = base - support. An object floats when its gap is over the limit (0.3 m) both ways
// (the higher of the two supports counts: a thing on a roof, a deck or a kerb is not afloat).
(() => {
    const g = window.__NH;
    const W = g.world, plan = W.plan, city = W.city;
    const V3 = g.scene.position.constructor, M4 = g.scene.matrixWorld.constructor;
    const _m = new M4(), _m2 = new M4(), _v = new V3();
    // ---- the terrain as drawn
    const T = city.terrain;
    const HM = plan.hm;
    let NX = 0, X0 = 0, Z0 = 0, CELL = 4;
    // the grid's numbers come from the chunks themselves: chunk 0 starts at i0 = 0
    const chunkOf = (x, z) => {
        if (!T || !T.grid) return null;
        // (CHUNK 64 cells of 4 m)
        const span = 256;
        const ci = Math.floor((x - FP.x0) / span), cj = Math.floor((z - FP.z0) / span);
        if (ci < 0 || cj < 0 || ci >= T.gcx || cj >= T.gcz) return null;
        return T.grid[cj * T.gcx + ci];
    };
    const FP = window.__FP = { x0: 0, z0: 0, nx: 0, limit: 0.3 };
    // the world's corner and the height map's row length, found from the terrain's chunks
    {
        const c0 = T.chunks[0];
        // a chunk's centre cx = x0 + (i0 + i1) / 2 * 4
        FP.x0 = c0.cx - (c0.i0 + c0.i1) / 2 * CELL; FP.z0 = c0.cz - (c0.j0 + c0.j1) / 2 * CELL;
        FP.nx = Math.round(HM.length / (Math.max(...T.chunks.map((c) => c.j1)) + 1));
        NX = FP.nx; X0 = FP.x0; Z0 = FP.z0;
    }
    const H = (i, j) => HM[j * NX + i];
    // height of the drawn terrain under (x, z) and which mesh it is ('near', 'far', or null: none drawn)
    FP.drawnTerrain = (x, z) => {
        const c = chunkOf(x, z);
        if (!c) return { h: null, mesh: null };
        const near = c.near && c.near.visible, far = c.far && c.far.visible;
        if (!near && !far) return { h: null, mesh: null };
        const step = near ? 1 : 4;
        const fx = (x - X0) / CELL, fz = (z - Z0) / CELL;
        let a = Math.floor((fx - c.i0) / step), b = Math.floor((fz - c.j0) / step);
        const nx = Math.floor((c.i1 - c.i0) / step), nz = Math.floor((c.j1 - c.j0) / step);
        a = Math.max(0, Math.min(nx - 1, a)); b = Math.max(0, Math.min(nz - 1, b));
        const i = c.i0 + a * step, j = c.j0 + b * step;
        const u = Math.max(0, Math.min(1, (fx - i) / step)), w = Math.max(0, Math.min(1, (fz - j) / step));
        const p = H(i, j), q = H(i + step, j), r = H(i, j + step), s = H(i + step, j + step);
        // the two triangles of a quad as terrain.js lays them: (p, r, q) and (q, r, s)
        const h = u + w <= 1 ? p + (q - p) * u + (r - p) * w : s + (r - s) * (1 - u) + (q - s) * (1 - w);
        return { h, mesh: near ? 'near' : 'far' };
    };
    // the tops of the solid things under (x, z) that are not above y
    const colTop = (x, z, y) => {
        let best = -1e9;
        const list = W.colliders.query(x, z, 0.6);
        for (let k = 0; k < list.length; k++) {
            const c = list[k];
            if (!c.alive || c.y1 > y || c.y1 < best) continue;
            const dx = x - c.x, dz = z - c.z;
            let inside;
            if (c.type === 1) inside = dx * dx + dz * dz <= c.r * c.r;
            else if (c.type === 2) { const lx = dx * c.cos + dz * c.sin, lz = -dx * c.sin + dz * c.cos; inside = Math.abs(lx) <= c.hx + 0.05 && Math.abs(lz) <= c.hz + 0.05; if (!inside) { const lx2 = dx * c.cos - dz * c.sin, lz2 = dx * c.sin + dz * c.cos; inside = Math.abs(lx2) <= c.hx + 0.05 && Math.abs(lz2) <= c.hz + 0.05; } }
            else inside = Math.abs(dx) <= c.hx + 0.05 && Math.abs(dz) <= c.hz + 0.05;
            if (inside) best = c.y1;
        }
        return best;
    };
    // ---- the city's own solid shapes as supports and holders (their records: buildings' boxes, gable roofs,
    // the plain boxes and cylinders of roofs, porches, tanks and stands, containers), in 8 m cells, made per scan
    let SUP = null, SELF = null;
    const SC = 8, skey = (i, j) => (j + 4096) * 8192 + i + 4096;
    FP.buildSupports = () => {
        SUP = new Map();
        const put = (s) => {
            const r = s.r;
            for (let j = Math.floor((s.z - r) / SC); j <= Math.floor((s.z + r) / SC); j++) for (let i = Math.floor((s.x - r) / SC); i <= Math.floor((s.x + r) / SC); i++) {
                const k = skey(i, j); let l = SUP.get(k); if (!l) SUP.set(k, l = []); l.push(s);
            }
        };
        const box = (rec, x, z, w, d, rot, y0, y1, gable) => put({ rec, x, z, hw: w / 2, hd: d / 2, c: Math.cos(rot || 0), s: Math.sin(rot || 0), y0, y1, gable: !!gable, r: Math.hypot(w, d) / 2 + 0.2 });
        // (from the fields as drawn: they hold what the chunks' records hold and what is made when a chunk is shown,
        // such as the boxes of the traffic lights further off)
        const F = city.F || {};
        const each = (f, fn) => { if (f) for (const d of f.chunks.values()) for (const b of d.items) fn(b); };
        each(F.boxes, (b) => box(b, b.x, b.z, b.w, b.d, b.rot, b.y0, b.y0 + b.h));
        each(F.gables, (b) => box(b, b.x, b.z, b.w, b.d, b.rot, b.y, b.y + b.h, true));
        each(F.plain, (b) => box(b, b.x, b.z, b.w, b.d, b.rot, b.y, b.y + b.h));
        each(F.cyl, (b) => put({ rec: b, x: b.x, z: b.z, rad: b.r, y0: b.y, y1: b.y + b.h, r: b.r + 0.2 }));
        each(F.containers, (b) => box(b, b.x, b.z, 12.2, 2.44, b.rot, b.y, b.y + 2.6));
    };
    // the local frame of a shape: (x, z) in it, or null when outside (with a margin m)
    const inShape = (s, x, z, m) => {
        const dx = x - s.x, dz = z - s.z;
        if (s.rad !== undefined) return dx * dx + dz * dz <= (s.rad + m) ** 2 ? 1 : 0;
        // (three.js turns by +rot about y: local x = dx cos - dz sin ... the inverse of the compose)
        const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
        if (Math.abs(lx) > s.hw + m || Math.abs(lz) > s.hd + m) return 0;
        return s.gable ? Math.max(0, 1 - Math.abs(lx) / s.hw) : 1;
    };
    // the top of a shape over (x, z): flat, or the slope of a gable roof
    const shapeTop = (s, x, z) => { const f = inShape(s, x, z, 0.02); if (!f) return -1e9; return s.gable ? s.y0 + (s.y1 - s.y0) * f : s.y1; };
    const supTop = (x, z, y) => {
        if (!SUP) return -1e9;
        const l = SUP.get(skey(Math.floor(x / SC), Math.floor(z / SC)));
        if (!l) return -1e9;
        let best = -1e9;
        for (let k = 0; k < l.length; k++) { const s = l[k]; if (s.rec === SELF || s.y0 > y) continue; const t = shapeTop(s, x, z); if (t <= y && t > best) best = t; }
        return best;
    };
    // a shape that touches the object's box at its base height (a stand, a wall, a post it is fixed to)
    const supHolds = (o) => {
        if (!SUP) return false;
        const m = 0.12, R = Math.hypot(o.ex, o.ez) / 2 + m;
        for (let j = Math.floor((o.cz - R) / SC); j <= Math.floor((o.cz + R) / SC); j++) for (let i = Math.floor((o.cx - R) / SC); i <= Math.floor((o.cx + R) / SC); i++) {
            const l = SUP.get(skey(i, j));
            if (!l) continue;
            for (let k = 0; k < l.length; k++) {
                const s = l[k];
                if (s.rec === SELF) continue;
                // (spans its base: stands on or is fixed to it; or starts at its top: it hangs from it)
                const spans = s.y0 <= o.base + 0.3 && s.y1 >= o.base - 0.05, hangs = s.y0 >= o.top - 0.2 && s.y0 <= o.top + 0.25;
                if (!spans && !hangs) continue;
                // the object's footprint (its box, grown) against the shape: the shape's centre side of it
                const px = Math.max(o.cx - o.ex / 2 - m, Math.min(s.x, o.cx + o.ex / 2 + m)), pz = Math.max(o.cz - o.ez / 2 - m, Math.min(s.z, o.cz + o.ez / 2 + m));
                if (inShape(s, px, pz, m)) return true;
            }
        }
        return false;
    };
    // extra supports a test can add (things of the world that are not colliders: e.g. a pier deck)
    FP.support = (x, z, base) => {
        const y = base + 0.35;
        const gL = W.groundAt(x, z, y);
        const ct = Math.max(colTop(x, z, y), supTop(x, z, y));
        // (the water's surface holds up what floats on it: lily pads, buoys, boats)
        // (round 12: at the surface as drawn, +2 cm for the ripple; was 5 cm under it, which a 0.3 m limit did not see)
        const logic = Math.max(gL, ct, W.baseWaterLevelAt(x, z) + 0.02);
        let drawn = logic;
        const nr = plan.nearestRoad(x, z, 12);
        const onRoad = nr && nr.dist < 6.5;
        if (!onRoad) {
            const d = FP.drawnTerrain(x, z);
            if (d.h !== null) {
                // the drawn terrain in place of the height map's (platforms, decks, floors and colliders still count)
                const gOther = gL > plan.heightAt(x, z) + 0.01 ? gL : -1e9;
                drawn = Math.max(d.h, gOther, ct, W.baseWaterLevelAt(x, z) + 0.02);
            }
        }
        return { logic, drawn };
    };
    const corners = [];
    for (let k = 0; k < 8; k++) corners.push(new V3());
    // the base and footprint of a box (geometry bounding box) under a matrix
    const measure = (bb, m, out) => {
        let minY = 1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let k = 0; k < 8; k++) {
            _v.set(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).applyMatrix4(m);
            if (_v.y < minY) minY = _v.y;
            if (_v.x < x0) x0 = _v.x; if (_v.x > x1) x1 = _v.x; if (_v.z < z0) z0 = _v.z; if (_v.z > z1) z1 = _v.z;
        }
        const e = m.elements;
        out.base = minY; out.ox = e[12]; out.oy = e[13]; out.oz = e[14]; out.cx = (x0 + x1) / 2; out.cz = (z0 + z1) / 2; out.ex = x1 - x0; out.ez = z1 - z0;
        out.top = -1e9; for (let k = 0; k < 8; k++) { _v.set(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).applyMatrix4(m); if (_v.y > out.top) out.top = _v.y; }
        return out;
    };
    // Is something solid touching the object's box at its base height (a collider whose footprint meets
    // the box's footprint, grown by 15 cm, and that spans from below the base to above it)?
    const attached = (o) => {
        const x0 = o.cx - o.ex / 2 - 0.15, x1 = o.cx + o.ex / 2 + 0.15, z0 = o.cz - o.ez / 2 - 0.15, z1 = o.cz + o.ez / 2 + 0.15;
        const list = W.colliders.query(o.cx, o.cz, Math.hypot(o.ex, o.ez) / 2 + 0.2);
        for (let k = 0; k < list.length; k++) {
            const c = list[k];
            if (!c.alive) continue;
            if (!(c.y0 <= o.base + 0.3 && c.y1 >= o.base - 0.05) && !(c.y0 >= o.top - 0.2 && c.y0 <= o.top + 0.25)) continue;
            // (the collider's own box, round for circles and turned boxes: near enough here)
            const r = c.type === 0 ? 0 : c.r;
            const hx = c.type === 0 ? c.hx : r, hz = c.type === 0 ? c.hz : r;
            if (c.x + hx < x0 || c.x - hx > x1 || c.z + hz < z0 || c.z - hz > z1) continue;
            // the object's own collider (it starts where the object starts) does not hold it up
            if (Math.abs(c.y0 - o.base) < 0.05 && Math.abs(c.x - o.ox) < 0.3 && Math.abs(c.z - o.oz) < 0.3) continue;
            return true;
        }
        return false;
    };
    // the gap of one object: base against the highest support over its footprint
    FP.gapOf = (o) => {
        // (the origin counts when it is in the box: a mesh made in world coordinates has its origin at 0, 0)
        const inBox = Math.abs(o.ox - o.cx) <= o.ex / 2 + 1 && Math.abs(o.oz - o.cz) <= o.ez / 2 + 1;
        const pts = inBox ? [[o.ox, o.oz], [o.cx, o.cz]] : [[o.cx, o.cz]];
        const rx = Math.min(o.ex * 0.35, 1.2), rz = Math.min(o.ez * 0.35, 1.2);
        pts.push([o.cx - rx, o.cz - rz], [o.cx + rx, o.cz - rz], [o.cx - rx, o.cz + rz], [o.cx + rx, o.cz + rz]);
        // fixed to something solid that reaches its base (a pole, a wall, a post): not afloat
        if (attached(o) || supHolds(o)) return { gapL: 0, gapD: 0, supL: o.base, supD: o.base, attached: true };
        let sL = -1e9, sD = -1e9;
        for (const [x, z] of pts) { const s = FP.support(x, z, o.base); if (s.logic > sL) sL = s.logic; if (s.drawn > sD) sD = s.drawn; }
        return { gapL: o.base - sL, gapD: o.base - sD, supL: sL, supD: sD };
    };
    // ---- what to scan: every field of the city (all the items of its chunks), and every other
    // instanced or plain mesh in the scene, by name
    const skipRoots = new Set(['instances (view)', 'instances (cascade 1)', 'instances (cascade 2)', 'instances (cascade 3)', 'instances (mirror)']);
    FP.names = new Map();
    // a name for a field: its own, its mesh's, its geometry's or material's, or where it is kept in the city
    FP.fieldName = (f, k) => {
        if (FP.names.has(f)) return FP.names.get(f);
        let n = f.name || f.mesh.name || (f.mesh.geometry && f.mesh.geometry.name) || '';
        const TREES = ['broadleaf', 'pine', 'palm', 'cypress', 'cactus', 'mangrove', 'bald cypress', 'sabal palm', 'live oak'];
        const PROPS = ['lamp', 'bench', 'bin', 'hydrant', 'bus stop', 'mailbox', 'umbrella', 'lifeguard tower', 'bollard', 'cone', 'barrier', 'traffic light', 'billboard', 'phone box', 'wind turbine', 'windsock', 'runway light'];
        if (!n && city.treeFields) for (const [type, tf] of Object.entries(city.treeFields)) {
            const k2 = tf.indexOf(f);
            if (k2 >= 0) { n = `tree ${TREES[type] || type} ${k2 ? 'crown' : 'trunk'}`; break; }
            if (tf.ring === f) { n = `far tree ${TREES[type] || type}`; break; }
        }
        if (!n && city.propFields) for (const [key, pf] of city.propFields) if (pf === f) { n = `prop ${PROPS[key >> 1] || key >> 1}${key & 1 ? ' (small)' : ''}`; break; }
        if (!n && city.F) for (const [key, pf] of Object.entries(city.F)) if (pf === f) { n = key; break; }
        if (!n) for (const key of Object.keys(city)) {
            const v = city[key];
            if (v === f) { n = key; break; }
            if (Array.isArray(v) && v.includes(f)) { n = `${key}[${v.indexOf(f)}]`; break; }
            if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Map)) { for (const kk of Object.keys(v)) if (v[kk] === f) { n = `${key}.${kk}`; break; } if (n) break; }
        }
        if (!n) n = `field${k}`;
        const mat = f.mesh.material;
        const mn = mat && !Array.isArray(mat) && mat.name ? mat.name : '';
        n = (f.constructor.name === 'RingField' ? 'far ' : '') + n + (mn && !n.includes(mn) ? ` (${mn})` : '');
        FP.names.set(f, n);
        return n;
    };
    // Names for the meshes nobody named: where they are kept in the game's systems (g.<system>.<key>,
    // two levels down, arrays and maps included), found once.
    FP.owner = new Map();
    // (round 12: run again at each scan, for the meshes made since: figure pools, shop signs)
    FP.nameOwners = () => {
        const seen = new Set();
        const visit = (v, label, depth) => {
            if (!v || typeof v !== 'object' || seen.has(v)) return;
            seen.add(v);
            if (v.isObject3D) {
                if (v.isMesh && !FP.owner.has(v)) FP.owner.set(v, label);
                if (depth > 0 && !v.isScene) v.traverse((m) => { if (m.isMesh && !FP.owner.has(m)) FP.owner.set(m, label); });
                return;
            }
            if (depth <= 0) return;
            if (v instanceof Map) { for (const [k, x] of v) visit(x, label, depth - 1); return; }
            if (Array.isArray(v)) { for (let i = 0; i < Math.min(v.length, 400); i++) { const cn = v[i] && !v[i].isObject3D && v[i].constructor && v[i].constructor !== Object ? v[i].constructor.name : ''; visit(v[i], cn ? `${label}[${cn}]` : label, depth - 1); } return; }
            if (ArrayBuffer.isView(v)) return;
            for (const k of Object.keys(v)) { if (k === 'scene' || k === 'renderer' || k === 'game' || k === 'g' || k === 'world' || k === 'parent') continue; visit(v[k], `${label}.${k}`, depth - 1); }
        };
        // (the player first: cars and people are drawn by their own systems)
        for (const k of ['player', 'parked', 'traffic', 'peds', 'people', 'animals', 'vehicles']) if (g[k]) visit(g[k], k, 3);
        if (W.landmarks) visit(W.landmarks, 'landmarks', 3);
        // (the postcards to find: they float and turn above the pavement on purpose)
        if (g.activities && g.activities.cards) for (const c of g.activities.cards) if (c.mesh) FP.owner.set(c.mesh, 'postcards');
        for (const k of Object.keys(city)) visit(city[k], `city.${k}`, 2);
        for (const k of Object.keys(g)) if (!['world', 'scene', 'renderer', 'ui', 'settings'].includes(k)) visit(g[k], k, 3);
    };
    FP.nameOwners();
    // (round 12) another mesh of the same group whose box spans the base of this one and meets its footprint
    const _bb = { };
    const heldBySibling = (m, o) => {
        const sibs = m.parent.children;
        for (let k = 0; k < sibs.length; k++) {
            const s2 = sibs[k];
            if (s2 === m || !s2.isMesh || !s2.visible || !s2.geometry || !s2.geometry.attributes.position) continue;
            if (!s2.geometry.boundingBox) s2.geometry.computeBoundingBox();
            measure(s2.geometry.boundingBox, s2.matrixWorld, _bb);
            if (_bb.base > o.base + 0.05 || _bb.top < o.base - 0.05) continue;
            if (Math.abs(_bb.cx - o.cx) > (_bb.ex + o.ex) / 2 + 0.05 || Math.abs(_bb.cz - o.cz) > (_bb.ez + o.ez) / 2 + 0.05) continue;
            return true;
        }
        return false;
    };
    FP.scan = (opts = {}) => {
        const cx = opts.x, cz = opts.z, R = opts.r || 400;
        const rows = [];
        const tot = {};
        FP.buildSupports();
        FP.nameOwners();
        FP.vehicleRoots = new Set((g.vehicles || []).map((v) => v.group).filter(Boolean));
        // (round 12) the player's own figure (its body parts are instances of a pool: each part is not a thing on the ground)
        FP.playerMeshes = new Set();
        { const seen = new Set(); const visit = (v, d) => { if (!v || typeof v !== 'object' || seen.has(v) || d < 0 || ArrayBuffer.isView(v)) return; seen.add(v); if (v.isObject3D) { v.traverse((m) => { if (m.isMesh) FP.playerMeshes.add(m); }); return; } if (Array.isArray(v)) { v.forEach((x) => visit(x, d - 1)); return; } if (v instanceof Map) return; for (const k of Object.keys(v)) if (k !== 'game' && k !== 'world' && k !== 'scene' && k !== 'g') visit(v[k], d - 1); }; visit(g.player, 4);
          // ... and every figure pool (people, shopkeepers, the crew: animated figures, their parts are instances of one mesh)
          const seenP = new Set(); const pools = (v, d) => { if (!v || typeof v !== 'object' || seenP.has(v) || d < 0 || ArrayBuffer.isView(v) || v.isObject3D) return; seenP.add(v); if (v.figures instanceof Set && v.mesh && v.mesh.isObject3D) { FP.playerMeshes.add(v.mesh); return; } let ks; try { ks = Object.keys(v); } catch (e) { return; } for (const k of ks) if (k !== 'world' && k !== 'scene' && k !== 'renderer' && k !== 'parent') { try { pools(v[k], d - 1); } catch (e) { /* a getter that throws */ } } };
          pools(g, 4); }
        // (the postcards are made district by district as the player comes: named at each scan)
        if (g.activities && g.activities.cards) for (const c of g.activities.cards) if (c.mesh) FP.owner.set(c.mesh, 'postcards');
        const add = (name, o, extra) => {
            if ((o.ox - cx) ** 2 + (o.oz - cz) ** 2 > R * R) return;
            if (!Number.isFinite(o.base)) return;
            // (round 12: the player on foot and what they hold, whatever mesh draws it: excluded by name before, now by place too)
            if (g.player && g.player.pos && g.mode === 'foot' && Math.hypot(o.cx - g.player.pos.x, o.cz - g.player.pos.z) < 2.0) return;
            const gp = FP.gapOf(o);
            const t = tot[name] || (tot[name] = { n: 0, float: 0, floatL: 0, floatD: 0, sink: 0, max: 0 });
            t.n++;
            const fl = Math.min(gp.gapL, gp.gapD) > FP.limit, flL = gp.gapL > FP.limit, flD = gp.gapD > FP.limit;
            if (fl) t.float++;
            if (flL) t.floatL++;
            if (flD) t.floatD++;
            if (Math.max(gp.gapL, gp.gapD) > t.max) t.max = Math.max(gp.gapL, gp.gapD);
            if (flL || flD) rows.push({ name, tm: FP.drawnTerrain(o.ox, o.oz).mesh, dc: Math.round(Math.hypot(o.ox - g.camera.position.x, o.oz - g.camera.position.z)), x: +o.ox.toFixed(1), z: +o.oz.toFixed(1), base: +o.base.toFixed(2), top: +o.top.toFixed(2), gapL: +gp.gapL.toFixed(2), gapD: +gp.gapD.toFixed(2), supL: +gp.supL.toFixed(2), supD: +gp.supD.toFixed(2), ...(extra || {}) });
        };
        const o = {};
        const seenMesh = new Set();
        // the city's fields
        (city.fields || []).forEach((f, k) => {
            seenMesh.add(f.mesh);
            const geo = f.mesh.geometry;
            if (!geo.boundingBox) geo.computeBoundingBox();
            const bb = geo.boundingBox;
            const name = FP.fieldName(f, k);
            if (opts.skip && opts.skip(name)) return;
            // the upper part of a two-part thing (a crown over its trunk: the trunk is measured)
            if (/ crown$/.test(name)) return;
            const mw = f.mesh.matrixWorld;
            for (const [ckey, d] of f.chunks) {
                if (Math.hypot(d.cx - cx, d.cz - cz) - d.rad > R) continue;
                const capOk = !f.capField || f.capField.chunks.has(ckey);
                const items = d.items, mats = d.mats;
                const fr = (f.radius || 1e9) + 4, cam = g.camera.position, inner = f.inner || 0;
                for (let i = 0; i < items.length; i++) {
                    const it = items[i];
                    if (f.blank && f.blank.has(it)) continue;
                    // (what the field draws: within its radius of the camera, beyond its inner radius for a ring)
                    if (it.x !== undefined) { const dd = (it.x - cam.x) ** 2 + (it.z - cam.z) ** 2; if (dd > fr * fr || dd < inner * inner) continue; if (it.onPlain && f.capField && (!capOk || dd > f.capField.radius ** 2)) continue; }
                    _m.fromArray(mats, i * 16).premultiply(mw);
                    measure(bb, _m, o);
                    SELF = it;
                    // (a plain box that is a wire: power and phone lines between poles hang on purpose)
                    const sub = name === 'plain' && it.h <= 0.05 && Math.min(it.w, it.d) <= 0.05 ? 'plain (wire)' : name;
                    add(sub, o, opts.rec ? { rec: opts.rec(it) } : undefined);
                    SELF = null;
                }
            }
        });
        // every other mesh: instanced ones per instance, plain ones as a whole (by the top-level group they are in)
        g.scene.updateMatrixWorld();
        g.scene.traverse((m) => {
            if (!m.isMesh || seenMesh.has(m) || skipRoots.has(m.name)) return;
            if (!m.visible) return;
            for (let p = m.parent; p; p = p.parent) if (!p.visible) return;
            // a top-level name: the first named ancestor (or the mesh's own)
            let root = m, label = m.name;
            for (let p = m; p && p !== g.scene; p = p.parent) { if (p.name) { label = p.name; root = p; } }
            if (opts.skipMesh && opts.skipMesh(m, label)) return;
            if (FP.playerMeshes.has(m)) return;
            // (a figure pool's mesh, whoever keeps it: its boxes carry the figures' aFx attribute, game/figure.js)
            if (m.isInstancedMesh && m.geometry && m.geometry.attributes.aFx) return;
            // (round 12: a car body drawn by a car instancer (carinst.js: aState, aWear): its wheels are another mesh, so its lowest point is
            // the body's clearance (12 to 26 cm); how cars stand is measured by cars_ground.mjs. The far stand-ins (one box) are still measured.)
            if (m.isInstancedMesh && m.geometry && m.geometry.attributes.aState && m.geometry.attributes.aWear && !/imp/.test(FP.owner.get(m) || '')) return;
            if (FP.vehicleRoots && (() => { for (let p = m; p; p = p.parent) if (FP.vehicleRoots.has(p)) return true; return false; })()) return;
            const geo = m.geometry;
            if (!geo || !geo.attributes.position) return;
            if (!geo.boundingBox) geo.computeBoundingBox();
            const bb = geo.boundingBox;
            if (!Number.isFinite(bb.min.y)) return;
            const isCard = g.activities && g.activities.cards && g.activities.cards.some((c) => c.mesh === m);
            // (round 12: a ring or column of light made from the activities' own shapes is a marker, whoever made it: shops, hunting cabins)
            const isMarker = g.activities && (geo === g.activities.ringGeo || geo === g.activities.beamGeo);
            const name = (m.isInstancedMesh ? '' : 'mesh ') + (isCard ? 'postcards' : isMarker ? 'activities: marker' : label || FP.owner.get(m) || geo.name || (m.material && m.material.name) || 'unnamed');
            if (opts.skip && opts.skip(name)) return;
            if (m.isInstancedMesh) {
                for (let i = 0; i < m.count; i++) {
                    m.getMatrixAt(i, _m2);
                    if (_m2.elements[0] === 0 && _m2.elements[5] === 0 && _m2.elements[10] === 0) continue;   // (a hidden slot: scaled to nothing)
                    _m.multiplyMatrices(m.matrixWorld, _m2);
                    measure(bb, _m, o);
                    add(name, o, { mesh: m.name || '', attrs: Object.keys(geo.attributes).join(','), cnt: m.count });
                }
            } else {
                measure(bb, m.matrixWorld, o);
                // (round 12) a part that rests on another part of the same object (a sign board on its own post) is held by it
                if (m.parent && m.parent !== g.scene && heldBySibling(m, o)) { const t = tot[name] || (tot[name] = { n: 0, float: 0, floatL: 0, floatD: 0, sink: 0, max: 0 }); t.n++; return; }
                add(name, o, { mesh: m.name || '', mi: `${m.material && m.material.type}/${geo.attributes.position.count}` });
            }
        });
        return { tot, rows };
    };
})();
