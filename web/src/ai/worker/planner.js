// Round 20 (AI): route finding and the police's plan, in a form a Web Worker can run (ai_worker.js) or the main thread
// can run itself when there is no worker (link.js). No three.js, no window, no game objects: the road graph comes in
// once as plain numbers (brain.js graphOf), questions and answers are typed arrays.
//
//   routes     A* over the junctions with a binary heap on typed arrays (the old one, ai/roadnet.js route(), kept its
//              open set in a Map and looked through all of it for the best node: milliseconds on a long way). The last
//              few hundred routes are remembered.
//   the plan   twice a second, for all patrol cars at once: who follows the player, who cuts him off further along his
//              road, who takes a side when he is slow (boxing in), and, when he is lost, which junction round the place
//              he was last seen each car searches. Every car gets a place to go and, when that place is new, the way
//              there. The main thread steers the cars; it never waits for a plan.

// the plan's numbers in (PIN, then PU for every car) and out (PO for every car)
export const PIN = 16;       // px, pz, pvx, pvz, wanted, seen, lastX, lastZ, lostFor, n, time, lastVx, lastVz, gun, routesMax, -
export const PU = 8;         // x, z, yaw, speed, flags (1 may pursue, 2 sees, 4 needs a way), target node it has a way to, id, -
export const PO = 8;         // role, tx, tz, target node, path start, path length, speed limit (0: none), -
export const ROLE = { PURSUE: 0, CUTOFF: 1, BOX: 2, SEARCH: 3, HOLD: 4 };

// the numbers the plan is tuned by (ai/tuning.js AI.police; sent with the graph, and again when changed)
const TUNE = { hotFor: 12, leadTime: 4.5, leadMax: 220, boxRange: 26, boxSpeed: 9, chasers: 2, searchRing: [45, 90, 150], searchSpeed: 15, searchHold: 5 };

export class Planner {
    constructor(graph, tune) {
        this.tune = Object.assign({}, TUNE, tune || {});
        const nodes = graph.nodes, edges = graph.edges, n = nodes.length;
        this.n = n;
        this.x = new Float32Array(n); this.z = new Float32Array(n);
        // the streets out of each junction: adjOff[i] .. adjOff[i + 1] in adjTo (the junction at the other end) and adjLen
        const deg = new Int32Array(n + 1);
        const open = (e, from) => !e.oneway || (e.oneway > 0) === (e.a === from);        // (a one-way street: its own way only)
        for (const e of edges) { if (!e) continue; if (open(e, e.a)) deg[e.a + 1]++; if (open(e, e.b)) deg[e.b + 1]++; }
        for (let i = 0; i < n; i++) deg[i + 1] += deg[i];
        this.adjOff = deg;
        this.adjTo = new Int32Array(deg[n]); this.adjLen = new Float32Array(deg[n]);
        const at = new Int32Array(n);
        for (const e of edges) {
            if (!e) continue;
            if (open(e, e.a)) { const k = deg[e.a] + at[e.a]++; this.adjTo[k] = e.b; this.adjLen[k] = e.len; }
            if (open(e, e.b)) { const k = deg[e.b] + at[e.b]++; this.adjTo[k] = e.a; this.adjLen[k] = e.len; }
        }
        for (let i = 0; i < n; i++) { this.x[i] = nodes[i].x; this.z[i] = nodes[i].z; }
        // the junctions in buckets of 160 m (for "the junction nearest to")
        let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
        for (let i = 0; i < n; i++) { if (this.adjOff[i + 1] === this.adjOff[i]) continue; const x = this.x[i], z = this.z[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
        if (x0 > x1) { x0 = z0 = 0; x1 = z1 = 1; }
        const B = this.B = 160;
        this.bx0 = x0; this.bz0 = z0; this.bw = Math.floor((x1 - x0) / B) + 1; this.bh = Math.floor((z1 - z0) / B) + 1;
        const cnt = new Int32Array(this.bw * this.bh + 1);
        const cellOf = (i) => Math.min(this.bh - 1, Math.max(0, Math.floor((this.z[i] - z0) / B))) * this.bw + Math.min(this.bw - 1, Math.max(0, Math.floor((this.x[i] - x0) / B)));
        for (let i = 0; i < n; i++) if (this.adjOff[i + 1] > this.adjOff[i]) cnt[cellOf(i) + 1]++;
        for (let c = 0; c < this.bw * this.bh; c++) cnt[c + 1] += cnt[c];
        this.bOff = cnt; this.bList = new Int32Array(cnt[this.bw * this.bh]);
        const bat = new Int32Array(this.bw * this.bh);
        for (let i = 0; i < n; i++) if (this.adjOff[i + 1] > this.adjOff[i]) { const c = cellOf(i); this.bList[cnt[c] + bat[c]++] = i; }
        // A*: what a search needs, made once
        this.g = new Float32Array(n); this.came = new Int32Array(n); this.mark = new Uint32Array(n); this.done = new Uint32Array(n); this.stamp = 0;
        this.heapN = new Int32Array(1024); this.heapF = new Float32Array(1024); this.heapLen = 0;
        this.path = new Int32Array(512);
        this.cache = new Map(); this.stats = { routes: 0, cached: 0, plans: 0, ms: 0, expanded: 0 };
        // the plan's own lists
        this.ahead = new Int32Array(64); this.aheadD = new Float32Array(64); this.cand = new Int32Array(96); this.candD = new Float32Array(96);
        this.order = new Int32Array(32); this.taken = new Int32Array(32);
    }

    nearestNode(x, z) {
        const B = this.B, ci = Math.floor((x - this.bx0) / B), cj = Math.floor((z - this.bz0) / B);
        let best = -1, bd = 1e18;
        const rmax = Math.max(this.bw, this.bh);
        for (let r = 0; r <= rmax; r++) {
            for (let j = cj - r; j <= cj + r; j++) {
                if (j < 0 || j >= this.bh) continue;
                const edge = j === cj - r || j === cj + r;
                for (let i = ci - r; i <= ci + r; i += edge ? 1 : 2 * r || 1) {
                    if (i < 0 || i >= this.bw) continue;
                    const c = j * this.bw + i;
                    for (let k = this.bOff[c]; k < this.bOff[c + 1]; k++) { const q = this.bList[k], dx = this.x[q] - x, dz = this.z[q] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = q; } }
                }
            }
            // (found one, and the next ring cannot hold a nearer one)
            if (best >= 0 && bd <= (r * B) * (r * B)) break;
        }
        return best < 0 ? 0 : best;
    }

    // ---- the heap (smallest f first)
    push(node, f) {
        if (this.heapLen >= this.heapN.length) { const N = new Int32Array(this.heapLen * 2), F = new Float32Array(this.heapLen * 2); N.set(this.heapN); F.set(this.heapF); this.heapN = N; this.heapF = F; }
        const N = this.heapN, F = this.heapF;
        let i = this.heapLen++;
        while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; N[i] = N[p]; F[i] = F[p]; i = p; }
        N[i] = node; F[i] = f;
    }
    pop() {
        const N = this.heapN, F = this.heapF, top = N[0], n = --this.heapLen;
        if (n > 0) {
            const node = N[n], f = F[n];
            let i = 0;
            for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && F[c + 1] < F[c]) c++; if (F[c] >= f) break; N[i] = N[c]; F[i] = F[c]; i = c; }
            N[i] = node; F[i] = f;
        }
        return top;
    }

    // The way from junction a to junction b: the junctions' ids in this.path, their number returned (0: no way found).
    route(a, b, maxNodes = 6000) {
        this.stats.routes++;
        if (a === b) { this.path[0] = a; return 1; }
        const key = a * this.n + b, hit = this.cache.get(key);
        if (hit) { this.stats.cached++; if (this.path.length < hit.length) this.path = new Int32Array(hit.length * 2); this.path.set(hit); return hit.length; }
        const x = this.x, z = this.z, g = this.g, came = this.came, mark = this.mark, done = this.done, st = ++this.stamp;
        const bx = x[b], bz = z[b];
        this.heapLen = 0;
        g[a] = 0; came[a] = -1; mark[a] = st;
        this.push(a, Math.abs(x[a] - bx) + Math.abs(z[a] - bz));
        let n = 0, found = false;
        while (this.heapLen && n++ < maxNodes) {
            const cur = this.pop();
            if (done[cur] === st) continue;
            done[cur] = st;
            if (cur === b) { found = true; break; }
            const gc = g[cur];
            for (let k = this.adjOff[cur]; k < this.adjOff[cur + 1]; k++) {
                const nb = this.adjTo[k], ng = gc + this.adjLen[k];
                if (mark[nb] === st && g[nb] <= ng) continue;
                mark[nb] = st; g[nb] = ng; came[nb] = cur;
                // (the straight distance: never more than the way, on streets at any angle)
                const hx = x[nb] - bx, hz = z[nb] - bz;
                this.push(nb, ng + Math.sqrt(hx * hx + hz * hz));
            }
        }
        this.stats.expanded += n;
        if (!found) return 0;
        let len = 0;
        for (let c = b; c >= 0; c = came[c]) len++;
        if (this.path.length < len) this.path = new Int32Array(len * 2);
        let i = len;
        for (let c = b; c >= 0; c = came[c]) this.path[--i] = c;
        if (this.cache.size > 400) this.cache.clear();
        this.cache.set(key, this.path.slice(0, len));
        return len;
    }

    // The junctions along the way the player is going: from the junction nearest to him, at each one the street that
    // leads on straightest, up to `far` metres. Fills this.ahead (ids) and this.aheadD (metres from the player).
    predict(px, pz, vx, vz, far) {
        const sp = Math.hypot(vx, vz);
        let cur = this.nearestNode(px + (sp > 1 ? vx / sp * 12 : 0), pz + (sp > 1 ? vz / sp * 12 : 0));
        let dx = sp > 1 ? vx / sp : 0, dz = sp > 1 ? vz / sp : 0;
        let d = Math.hypot(this.x[cur] - px, this.z[cur] - pz), n = 0, prev = -1;
        this.ahead[n] = cur; this.aheadD[n++] = d;
        if (sp <= 1) return n;
        while (d < far && n < this.ahead.length) {
            let best = -1, bs = -2, bl = 0;
            for (let k = this.adjOff[cur]; k < this.adjOff[cur + 1]; k++) {
                const nb = this.adjTo[k];
                if (nb === prev) continue;
                const ex = this.x[nb] - this.x[cur], ez = this.z[nb] - this.z[cur], l = Math.hypot(ex, ez) || 1;
                const s = (ex * dx + ez * dz) / l;
                if (s > bs) { bs = s; best = nb; bl = l; }
            }
            if (best < 0 || bs < -0.2) break;
            dx = (this.x[best] - this.x[cur]) / bl; dz = (this.z[best] - this.z[cur]) / bl;
            prev = cur; cur = best; d += bl;
            this.ahead[n] = cur; this.aheadD[n++] = d;
        }
        return n;
    }

    // The junctions between r0 and r1 metres (along the streets) from junction `from`: into this.cand / this.candD.
    ring(from, r0, r1, max) {
        const g = this.g, mark = this.mark, done = this.done, st = ++this.stamp;
        this.heapLen = 0; g[from] = 0; mark[from] = st; this.push(from, 0);
        let n = 0, guard = 0;
        while (this.heapLen && guard++ < 3000) {
            const cur = this.pop();
            if (done[cur] === st) continue;
            done[cur] = st;
            const gc = g[cur];
            if (gc > r1) break;
            if (gc >= r0 && n < max) { this.cand[n] = cur; this.candD[n++] = gc; }
            for (let k = this.adjOff[cur]; k < this.adjOff[cur + 1]; k++) {
                const nb = this.adjTo[k], ng = gc + this.adjLen[k];
                if (mark[nb] === st && g[nb] <= ng) continue;
                mark[nb] = st; g[nb] = ng; this.push(nb, ng);
            }
        }
        return n;
    }

    // The plan. inp: PIN numbers, then PU for each of n cars. out: PO for each car. paths: junction ids (the ways of the
    // cars that got a new one). Returns how many ids were written to paths.
    plan(inp, n, out, paths) {
        const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
        const T = this.tune;
        let px = inp[0], pz = inp[1], pvx = inp[2], pvz = inp[3];
        const seen = inp[5] > 0.5, lx = inp[6], lz = inp[7], lostFor = inp[8], time = inp[10], lvx = inp[11], lvz = inp[12];
        let routesLeft = inp[14] > 0 ? inp[14] : 99;
        // just lost (a hot pursuit): they take it that he has kept to the road he was on, at the speed he had, and chase
        // the place that puts him at; only after `hotFor` seconds without a sight of him does the search begin
        const lsp = Math.hypot(lvx, lvz);
        const hot = !seen && lostFor < T.hotFor && lsp > 4;
        if (hot) {
            const gone = lsp * lostFor, na0 = this.predict(lx, lz, lvx, lvz, gone + 40);
            let k = 0;
            while (k < na0 - 1 && this.aheadD[k] < gone) k++;
            const node = this.ahead[k], prev = k > 0 ? this.ahead[k - 1] : -1;
            px = this.x[node]; pz = this.z[node];
            if (prev >= 0) { const ex = px - this.x[prev], ez = pz - this.z[prev], l = Math.hypot(ex, ez) || 1; pvx = ex / l * lsp; pvz = ez / l * lsp; } else { pvx = lvx; pvz = lvz; }
        }
        const sp = Math.hypot(pvx, pvz);
        let pn = 0;
        if (this.order.length < n) { this.order = new Int32Array(n * 2); this.taken = new Int32Array(n * 2); }
        const order = this.order;
        // the cars by their distance to the player (or to where he was last seen), the nearest first
        const cx = seen ? px : lx, cz = seen ? pz : lz;
        let m = 0;
        for (let i = 0; i < n; i++) {
            const o = PIN + i * PU, r = i * PO;
            out[r] = ROLE.HOLD; out[r + 1] = inp[o]; out[r + 2] = inp[o + 1]; out[r + 3] = -1; out[r + 4] = 0; out[r + 5] = 0; out[r + 6] = 0; out[r + 7] = 0;
            if (!(inp[o + 4] & 1)) continue;
            const d = (inp[o] - cx) * (inp[o] - cx) + (inp[o + 1] - cz) * (inp[o + 1] - cz);
            let k = m++;
            while (k > 0) { const j = order[k - 1], oj = PIN + j * PU; const dj = (inp[oj] - cx) * (inp[oj] - cx) + (inp[oj + 1] - cz) * (inp[oj + 1] - cz); if (dj <= d) break; order[k] = j; k--; }
            order[k] = i;
        }
        let nTaken = 0;
        const taken = this.taken;
        const isTaken = (node) => { for (let k = 0; k < nTaken; k++) if (taken[k] === node) return true; return false; };
        // a car's way to junction `node`: written to paths when it is not the way the car already has
        const way = (i, node) => {
            const o = PIN + i * PU, r = i * PO;
            out[r + 3] = node;
            if (inp[o + 5] === node && !(inp[o + 4] & 4)) return;         // it has this way already
            if (routesLeft <= 0) { out[r + 3] = inp[o + 5]; return; }           // (no worker: a few ways a plan, the rest next time)
            routesLeft--;
            // (from the junction the car is heading for: the one nearest to a place 45 m ahead of a moving car, so that
            // a new way never begins with a turn back to the junction just passed)
            const usp = inp[o + 3], uy = inp[o + 2], ah = usp > 2 ? 45 : 0;
            const from = this.nearestNode(inp[o] + Math.sin(uy) * ah, inp[o + 1] + Math.cos(uy) * ah);
            const len = this.route(from, node);
            if (len <= 0 || pn + len > paths.length) { out[r + 3] = -1; return; }
            // (the first junction is dropped when the car is already past it, on the way to the second)
            let s = 0;
            if (len > 1) {
                const ax = this.x[this.path[0]], az = this.z[this.path[0]], bx = this.x[this.path[1]], bz = this.z[this.path[1]];
                const ex = bx - ax, ez = bz - az, t = ((inp[o] - ax) * ex + (inp[o + 1] - az) * ez) / (ex * ex + ez * ez || 1);
                if (t > 0.05) s = 1;
            }
            out[r + 4] = pn; out[r + 5] = len - s;
            for (let k = s; k < len; k++) paths[pn++] = this.path[k];
        };
        if (seen || hot || lostFor < 2.5) {
            // ---- he is in sight (or was a moment ago)
            const lead = Math.min(T.leadMax, Math.max(50, sp * T.leadTime));
            // (his way is looked along further the more cars there are to place on it)
            const na = this.predict(px, pz, pvx, pvz, lead + 80 + 120 * Math.max(0, m - T.chasers));
            const slow = sp < T.boxSpeed;
            // (standing, "ahead of him" is the far side from the nearest car: the same for all of them)
            let sfx = 1, sfz = 0;
            if (m) { const o0 = PIN + order[0] * PU, l = Math.hypot(px - inp[o0], pz - inp[o0 + 1]) || 1; sfx = (px - inp[o0]) / l; sfz = (pz - inp[o0 + 1]) / l; }
            let chasers = 0, boxed = 0, cut = 0;
            for (let q = 0; q < m; q++) {
                const i = order[q], o = PIN + i * PU, r = i * PO;
                const ux = inp[o], uz = inp[o + 1];
                const d = Math.hypot(ux - px, uz - pz);
                if (slow && d < T.boxRange * 2.5 && boxed < 4) {
                    // he is slow (or has stopped): the cars near him take a side each. Ahead of him, then his left and
                    // right, then behind
                    const hs = sp > 1.5 ? 1 / sp : 0;
                    let fx = pvx * hs, fz = pvz * hs;
                    if (!hs) { fx = sfx; fz = sfz; }
                    const slot = boxed++;
                    const ax = slot === 0 ? 1 : slot === 3 ? -1 : 0.15, sx = slot === 1 ? 1 : slot === 2 ? -1 : 0;
                    out[r] = ROLE.BOX;
                    out[r + 1] = px + (fx * ax + fz * sx) * 7.5; out[r + 2] = pz + (fz * ax - fx * sx) * 7.5;
                    way(i, this.ahead[0]);
                    continue;
                }
                if (chasers < T.chasers) {
                    // the nearest follow him
                    chasers++;
                    out[r] = ROLE.PURSUE; out[r + 1] = px; out[r + 2] = pz;
                    way(i, this.ahead[0]);
                    continue;
                }
                // cut him off: a junction on his way that this car reaches before he does (the furthest such one within the
                // lead), or failing that the furthest one; each junction for one car
                let best = -1, bestScore = -1e9;
                if (sp > 3) for (let k = 1; k < na; k++) {
                    const node = this.ahead[k];
                    if (isTaken(node)) continue;
                    const mine = Math.hypot(this.x[node] - ux, this.z[node] - uz) * 1.25 / 26;         // (seconds: a patrol car at speed)
                    const his = this.aheadD[k] / Math.max(6, sp);
                    const margin = his - mine;
                    // (soonest first among those it can make; among those it cannot, the one it misses by least)
                    const score = margin >= 0.5 ? 100 - this.aheadD[k] * 0.1 + cut * this.aheadD[k] * 0.15 : margin;
                    if (score > bestScore) { bestScore = score; best = k; }
                }
                if (best >= 0) {
                    const node = this.ahead[best];
                    taken[nTaken++] = node; cut++;
                    out[r] = ROLE.CUTOFF; out[r + 1] = this.x[node]; out[r + 2] = this.z[node];
                    way(i, node);
                } else {
                    out[r] = ROLE.PURSUE; out[r + 1] = px; out[r + 2] = pz;
                    way(i, this.ahead[0]);
                }
            }
        } else {
            // ---- lost: search round where he was last seen. The first car goes on the way he was going; the others take
            // junctions on rings round the place, spread round the compass, and move on to the next every few seconds
            const from = this.nearestNode(lx, lz);
            const na = this.predict(lx, lz, lvx, lvz, 160);
            const turn = Math.floor(time / T.searchHold);
            // (the junctions within the widest ring, by road; further when there are fewer of them than cars)
            const R = T.searchRing[T.searchRing.length - 1] + 30;
            let nc = this.ring(from, 0, R, this.cand.length);
            if (nc < m + 1) nc = this.ring(from, 0, R * 1.8, this.cand.length);
            for (let q = 0; q < m; q++) {
                const i = order[q], o = PIN + i * PU, r = i * PO, id = inp[o + 6] | 0;
                let node = -1;
                if (q === 0 && na > 1) node = this.ahead[Math.min(na - 1, 1 + (turn % 3))];
                if (node < 0 || isTaken(node)) {
                    node = -1;
                    // the junction nearest to this car's ring (the rings are taken in turn) and compass point (which turns with the time)
                    const ringI = (q + turn) % T.searchRing.length, mid = (T.searchRing[ringI] + (ringI ? T.searchRing[ringI - 1] : 0)) / 2;
                    const ang = (id * 2.399963 + turn * 1.1) % 6.2832, wx = Math.sin(ang), wz = Math.cos(ang);
                    let bs = -1e9;
                    for (let k = 0; k < nc; k++) {
                        const c = this.cand[k];
                        if (isTaken(c)) continue;
                        const ex = this.x[c] - lx, ez = this.z[c] - lz, l = Math.hypot(ex, ez) || 1;
                        const s = (ex * wx + ez * wz) / l - Math.abs(this.candD[k] - mid) / 120;
                        if (s > bs) { bs = s; node = c; }
                    }
                }
                if (node < 0) node = from;
                taken[nTaken++] = node;
                out[r] = ROLE.SEARCH; out[r + 1] = this.x[node]; out[r + 2] = this.z[node]; out[r + 6] = T.searchSpeed;
                way(i, node);
            }
        }
        this.stats.plans++;
        if (t0) this.stats.ms = performance.now() - t0;
        return pn;
    }
}
