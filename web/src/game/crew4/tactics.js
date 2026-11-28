// What the AI crew and their enemies know of the ground they fight on:
//
//   Sight       line-of-sight questions (the static colliders and smoke clouds), answered
//               from a cache and limited to a budget of new ray casts each frame
//   CoverMap    the places to take cover round the job: points on a 2 m grid within 30 m
//               of the site, each with the directions it is sheltered from (eight probes at
//               chest height), found a few dozen a frame while the job starts
//   Mover       walking a body towards a goal: probes ahead to step round walls, keeps out
//               of the colliders, apart from the others, and notices when it is stuck
//
// Nothing here makes objects once a job is running (the points are made while the map is
// built, the cache reuses its entries).

const DIR8 = [];
for (let k = 0; k < 8; k++) DIR8.push([Math.sin(k * Math.PI / 4), Math.cos(k * Math.PI / 4)]);

// ---------------------------------------------------------------------- line of sight
export class Sight {
    constructor(game) {
        this.game = game;
        this.cache = new Map();
        this.budget = 22;            // new ray casts a frame
        this.left = this.budget;
        this.stats = { casts: 0, hits: 0, frames: 0, starved: 0 };
        this.t = 0;
    }
    frame(dt) { this.t += dt; this.left = this.budget; this.stats.frames++; if (this.cache.size > 900) this.prune(); }
    prune() { for (const [k, e] of this.cache) if (this.t - e.t > 3) this.cache.delete(k); }
    // A raw cast now (counts against the budget; no cache).
    ray(ax, ay, az, bx, by, bz) {
        this.left--; this.stats.casts++;
        const g = this.game;
        if (g.world.colliders.raycast(ax, ay, az, bx, by, bz, 0.5) < 1) return false;
        const O = g.ordnance;
        if (O && O.clouds && O.clouds.length && O.blocks(ax, ay, az, bx, by, bz)) return false;
        return true;
    }
    // Is b seen from a? key: a stable name for the pair; ttl: how old an answer may be.
    // Over budget, the last answer (however old) or `dflt` is given.
    see(key, ax, ay, az, bx, by, bz, ttl = 0.35, dflt = false) {
        const e = this.cache.get(key);
        if (e && this.t - e.t < ttl) { this.stats.hits++; return e.v; }
        if (this.left <= 0) { this.stats.starved++; return e ? e.v : dflt; }
        const v = this.ray(ax, ay, az, bx, by, bz);
        if (e) { e.v = v; e.t = this.t; } else this.cache.set(key, { v, t: this.t });
        return v;
    }
    clear() { this.cache.clear(); }
}

// Is (x, z) inside a collider (with pad metres round the body)? y: the feet.
export function inside(c, x, z, y, pad) {
    if (!c.alive || c.y1 < y + 0.25 || c.y0 > y + 1.7) return false;
    if (c.type === 1) return (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2;
    if (c.type === 2) { const dx = x - c.x, dz = z - c.z; const lx = dx * c.cos + dz * c.sin, lz = -dx * c.sin + dz * c.cos; return Math.abs(lx) < c.hx + pad && Math.abs(lz) < c.hz + pad; }
    return Math.abs(x - c.x) < c.hx + pad && Math.abs(z - c.z) < c.hz + pad;
}
// Push a circle of radius r out of the colliders near it (walls, cover blocks, posts).
export function pushOut(cols, p, r) {
    const list = cols.query(p.x, p.z, 2);
    for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!c.alive || c.y1 < p.y + 0.3 || c.y0 > p.y + 1.7) continue;
        if (c.type === 1) {
            const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
            if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
        } else {
            const cs = c.type === 2 ? c.cos : 1, sn = c.type === 2 ? c.sin : 0;
            const dx = p.x - c.x, dz = p.z - c.z;
            const lx = dx * cs + dz * sn, lz = -dx * sn + dz * cs;
            const ox = c.hx + r - Math.abs(lx), oz = c.hz + r - Math.abs(lz);
            if (ox > 0 && oz > 0) {
                let nx = lx, nz = lz;
                if (ox < oz) nx = Math.sign(lx || 1) * (c.hx + r); else nz = Math.sign(lz || 1) * (c.hz + r);
                p.x = c.x + nx * cs - nz * sn; p.z = c.z + nx * sn + nz * cs;
            }
        }
    }
}

// ---------------------------------------------------------------------- cover
export class CoverMap {
    constructor(game) {
        this.game = game;
        this.pts = [];               // { x, y, z, mask (bit k: sheltered towards DIR8[k]), by (who has it), byT }
        this.queue = null;
        this.cx = 0; this.cz = 0; this.cy = 0;
        this.busy = false;
    }
    // Find the cover round (x, z): a grid of candidates, probed `per` a frame from now on.
    // (seeds: [x, z, ...] candidates probed first: beside the cover the job put down)
    begin(x, z, r = 30, seeds = null) {
        this.pts.length = 0;
        this.cx = x; this.cz = z; this.cy = this.game.world.groundAt(x, z, 500);
        const q = seeds ? seeds.slice() : [];
        for (let gz = -r; gz <= r; gz += 2) for (let gx = -r; gx <= r; gx += 2) if (gx * gx + gz * gz <= r * r) q.push(x + gx, z + gz);
        this.queue = q; this.qi = 0; this.busy = true;
    }
    // A cover point added by hand (beside a cover block the job put down, by the getaway car).
    add(x, z, mask) { const y = this.game.world.groundAt(x, z, this.cy + 4); this.pts.push({ x, y, z, mask, by: null, byT: 0 }); }
    // (per: the most candidates a frame; ms: stop once this much time has gone)
    step(per = 40, ms = 0.6) {
        if (!this.busy) return;
        const g = this.game, cols = g.world.colliders, t0 = performance.now();
        for (let n = 0; n < per && this.qi < this.queue.length; n++) {
            if ((n & 3) === 3 && performance.now() - t0 > ms) break;
            const x = this.queue[this.qi++], z = this.queue[this.qi++];
            const y = g.world.groundAt(x, z, this.cy + 4);
            if (Math.abs(y - this.cy) > 3) continue;
            const near = cols.query(x, z, 2);
            let bad = false;
            for (let i = 0; i < near.length && !bad; i++) if (inside(near[i], x, z, y, 0.35)) bad = true;
            if (bad) continue;
            let mask = 0;
            for (let k = 0; k < 8; k++) {
                const d = DIR8[k];
                if (cols.raycast(x, y + 0.95, z, x + d[0] * 1.4, y + 0.95, z + d[1] * 1.4, 0.9) < 1) mask |= 1 << k;
            }
            if (mask) this.pts.push({ x, y, z, mask, by: null, byT: 0 });
        }
        if (this.qi >= this.queue.length) { this.busy = false; this.queue = null; }
    }
    // Is point p sheltered from a threat at (tx, tz) by its probes? (no ray cast: the guess)
    shelters(p, tx, tz) {
        const a = Math.atan2(tx - p.x, tz - p.z);
        let k = Math.round(a / (Math.PI / 4)); k = ((k % 8) + 8) % 8;
        return (p.mask >> k) & 1;
    }
    near(x, z, r, out) {
        out.length = 0;
        const r2 = r * r;
        for (const p of this.pts) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r2) out.push(p);
        return out;
    }
    clear() { this.pts.length = 0; this.queue = null; this.busy = false; }
}

// ---------------------------------------------------------------------- walking
// b: { x, y, z, yaw, vx, vz, stuckT, progT, lastX, lastZ } moved towards (gx, gz) at speed.
export function walk(game, b, gx, gz, speed, dt, others) {
    const cols = game.world.colliders;
    // (inside a walk-in bank the way goes through its doors and down its stairs: the next point on
    // that way, from world/interiors/banks.js; the distance returned stays the one to the real goal)
    const tgx = gx, tgz = gz;
    const wp = game.banks && game.banks.on ? game.banks.waypoint(b, gx, gz) : null;
    if (wp) { gx = wp.x; gz = wp.z; }
    let dx = gx - b.x, dz = gz - b.z;
    const d = wp ? Math.max(0.3, Math.hypot(dx, dz)) : Math.hypot(dx, dz);
    if (d < 0.25 || speed <= 0) { b.speed = 0; return d; }
    dx /= d; dz /= d;
    // probes ahead at knee and chest height: steer round what is in the way
    const look = Math.min(1.8, d);
    const blocked = (ax, az) => cols.raycast(b.x, b.y + 0.8, b.z, b.x + ax * look, b.y + 0.8, b.z + az * look, 0.6) < 1;
    if (blocked(dx, dz)) {
        let best = null;
        for (const a of [0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
            const s = (b.side || 1) * a, c = Math.cos(s), sn = Math.sin(s);
            const ax = dx * c + dz * sn, az = -dx * sn + dz * c;
            if (!blocked(ax, az)) { best = [ax, az]; if (a > 0) b.side = b.side || 1; break; }
        }
        if (best) { dx = best[0]; dz = best[1]; } else { dx = -dx; dz = -dz; b.side = -(b.side || 1); }
    }
    // apart from the others (the player and the rest of the crew)
    if (others) for (const o of others) {
        if (o === b) continue;
        const ox = b.x - o.x, oz = b.z - o.z, od = ox * ox + oz * oz;
        if (od < 1.2 && od > 1e-4) { const k = (1.1 - Math.sqrt(od)) * 1.4; dx += ox * k; dz += oz * k; }
    }
    const l = Math.hypot(dx, dz) || 1;
    const step = Math.min(d, speed * dt);
    b.x += dx / l * step; b.z += dz / l * step;
    pushOut(cols, b, 0.32);
    b.y = game.world.groundAt(b.x, b.z, b.y + 1.2);
    b.yawMove = Math.atan2(dx, dz);
    b.speed = speed;
    return wp ? Math.hypot(tgx - b.x, tgz - b.z) : d;
}
// Has b made progress towards its goal? Returns seconds without progress.
export function stuck(b, dt, wantMove) {
    if (!wantMove) { b.stuckT = 0; b.lastX = b.x; b.lastZ = b.z; b.progT = 0; return 0; }
    b.progT = (b.progT || 0) + dt;
    if (b.progT > 1.2) {
        const m = Math.hypot(b.x - (b.lastX ?? b.x), b.z - (b.lastZ ?? b.z));
        b.stuckT = m < 0.5 ? (b.stuckT || 0) + b.progT : 0;
        b.lastX = b.x; b.lastZ = b.z; b.progT = 0;
    }
    return b.stuckT || 0;
}
export { DIR8 };
