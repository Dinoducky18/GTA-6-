// Round 20 (AI): a spatial hash over a list of things with a place (people, cars), rebuilt in one pass and asked
// without making anything. It takes the place of the all-pairs loops (every car against every person, every patrol car
// against every car): a question costs what is near, not what exists.
//
//   const grid = new Grid(8);                 cells of 8 m
//   grid.begin(n);  for (i ...) grid.add(i, x, z);        once a frame (or less often)
//   const k = grid.near(x, z, r, out);        indices of the things whose cell touches the square of half size r round
//                                             (x, z), written into out (an Int32Array); returns how many. The caller
//                                             checks the real distance.
//
// Cells are kept in a flat open-addressed table of linked lists (as ai/worker/brain.js does for the cars).

export class Grid {
    constructor(cell = 8, slots = 1024) {
        this.cell = cell;
        this.mask = slots - 1;                 // (slots: a power of two)
        this.key = new Int32Array(slots);
        this.head = new Int32Array(slots);
        this.used = new Uint32Array(slots);    // the build that last used the slot (no clearing between builds)
        this.next = new Int32Array(64);
        this.stamp = 0;
        this.n = 0;
        this.qx = 0.5; this.qz = 0.5; this.qr = 0.5;
    }

    begin(n) {
        if (this.next.length < n) this.next = new Int32Array(Math.max(n, this.next.length * 2));
        // (a table that is over half full is doubled: the lists stay short)
        if (n * 2 > this.mask + 1) {
            let s = this.mask + 1; while (s < n * 2) s *= 2;
            this.mask = s - 1; this.key = new Int32Array(s); this.head = new Int32Array(s); this.used = new Uint32Array(s); this.stamp = 0;
        }
        this.stamp++;
        this.n = 0;
    }

    slot(key) {
        const mask = this.mask, used = this.used, st = this.stamp, keys = this.key;
        let h = (Math.imul(key, 0x9E3779B1) >>> 12) & mask;
        while (used[h] === st && keys[h] !== key) h = (h + 1) & mask;
        return h;
    }

    add(i, x, z) {
        const c = this.cell;
        const key = (Math.floor(x / c) * 16384 + Math.floor(z / c)) | 0;
        const h = this.slot(key);
        if (this.used[h] !== this.stamp) { this.used[h] = this.stamp; this.key[h] = key; this.head[h] = -1; }
        this.next[i] = this.head[h]; this.head[h] = i;
        this.n++;
    }

    // The whole of a list of things with .x and .z at once: their places are copied into xs and zs (typed arrays) and
    // the hash is built. (One call with no fractions among its arguments: a fraction handed to a function is a new number
    // on the heap, and add(i, x, z) for every person and car every frame was two.)
    fillA(list, n, xs, zs) {
        this.begin(n);
        const c = this.cell, mask = this.mask, used = this.used, keys = this.key, head = this.head, next = this.next, st = this.stamp;
        for (let i = 0; i < n; i++) {
            const o = list[i], x = o.x, z = o.z;
            xs[i] = x; zs[i] = z;
            const key = (Math.floor(x / c) * 16384 + Math.floor(z / c)) | 0;
            let h = (Math.imul(key, 0x9E3779B1) >>> 12) & mask;
            while (used[h] === st && keys[h] !== key) h = (h + 1) & mask;
            if (used[h] !== st) { used[h] = st; keys[h] = key; head[h] = -1; }
            next[i] = head[h]; head[h] = i;
        }
        this.n = n;
    }

    // (the same again, word for word: a function that reads two kinds of thing reads both slowly and makes a number
    // for every fraction it reads; each list of one kind has its own copy)
    fillB(list, n, xs, zs) {
        this.begin(n);
        const c = this.cell, mask = this.mask, used = this.used, keys = this.key, head = this.head, next = this.next, st = this.stamp;
        for (let i = 0; i < n; i++) {
            const o = list[i], x = o.x, z = o.z;
            xs[i] = x; zs[i] = z;
            const key = (Math.floor(x / c) * 16384 + Math.floor(z / c)) | 0;
            let h = (Math.imul(key, 0x9E3779B1) >>> 12) & mask;
            while (used[h] === st && keys[h] !== key) h = (h + 1) & mask;
            if (used[h] !== st) { used[h] = st; keys[h] = key; head[h] = -1; }
            next[i] = head[h]; head[h] = i;
        }
        this.n = n;
    }

    // near() for the place left in this.qx, this.qz, this.qr (set the three fields, then call: no fractions are handed over)
    nearQ(out) {
        if (!this.n) return 0;
        const x = this.qx, z = this.qz, r = this.qr;
        const c = this.cell, st = this.stamp, used = this.used, head = this.head, next = this.next, keys = this.key, mask = this.mask, cap = out.length;
        const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c);
        let k = 0;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const key = (i * 16384 + j) | 0;
            let h = (Math.imul(key, 0x9E3779B1) >>> 12) & mask;
            while (used[h] === st && keys[h] !== key) h = (h + 1) & mask;
            if (used[h] !== st) continue;
            for (let q = head[h]; q >= 0; q = next[q]) { if (k < cap) out[k++] = q; }
        }
        return k;
    }

    near(x, z, r, out) { this.qx = x; this.qz = z; this.qr = r; return this.nearQ(out); }

    // is anything within r of (x, z)? xs, zs: the places by index (typed arrays filled by whoever built the grid)
    any(x, z, r, xs, zs, but = -1) {
        if (!this.n) return false;
        const c = this.cell, st = this.stamp, used = this.used, head = this.head, next = this.next, r2 = r * r;
        const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const h = this.slot((i * 16384 + j) | 0);
            if (used[h] !== st) continue;
            for (let q = head[h]; q >= 0; q = next[q]) {
                if (q === but) continue;
                const dx = xs[q] - x, dz = zs[q] - z;
                if (dx * dx + dz * dz < r2) return true;
            }
        }
        return false;
    }
}
