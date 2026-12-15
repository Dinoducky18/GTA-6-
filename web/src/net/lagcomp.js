// Round 31 (multiplayer): lag compensation. Each player sees the others a little in the past (the line's delay and the
// smoothing delay), so when a player's game says "I passed this checkpoint at host time T", the host checks it against
// where that player really was at T, not where the player is now (which may already be 20 m further on). The host keeps
// a second or two of every player's positions on its own clock and can look back ("rewind") to any moment in it.
//
// What it is used for: race checkpoints and the finish (game/mpmodes.js): the claim is accepted when the player was
// within reach of the gate at the time claimed. The look-back is limited to MAX_REWIND: a claim further back than that
// (a very bad line, or a game that lies) is refused, so nobody can claim things long after the fact.
// Nothing here allocates per frame once a player's ring is full.

export const KEEP_MS = 2000;           // history kept per player
export const MAX_REWIND = 1000;        // ms: the furthest back a claim may be checked

export class History {
    constructor() { this.rings = new Map(); }

    // A position of player `id` at host time t (ms)
    add(id, t, x, y, z) {
        let r = this.rings.get(id);
        if (!r) this.rings.set(id, r = []);
        if (r.length && t <= r[r.length - 1].t) return;
        const e = r.length && r[0].t < t - KEEP_MS ? r.shift() : {};
        e.t = t; e.x = x; e.y = y; e.z = z;
        r.push(e);
    }
    drop(id) { this.rings.delete(id); }
    // the host time of the newest position known for player id (-Infinity: none)
    newest(id) { const r = this.rings.get(id); return r && r.length ? r[r.length - 1].t : -Infinity; }

    // Where player `id` was at host time t: fills out {x, y, z}; false when nothing is known for then
    at(id, t, out) {
        const r = this.rings.get(id);
        if (!r || !r.length || t < r[0].t - 50 || t > r[r.length - 1].t + 250) return false;
        let i = r.length - 1;
        while (i > 0 && r[i].t > t) i--;
        const a = r[i], b = r[i + 1];
        if (!b || t <= a.t) { out.x = a.x; out.y = a.y; out.z = a.z; return true; }
        const k = (t - a.t) / Math.max(1, b.t - a.t);
        out.x = a.x + (b.x - a.x) * k; out.y = a.y + (b.y - a.y) * k; out.z = a.z + (b.z - a.z) * k;
        return true;
    }

    // Was player `id` within `reach` metres (on the ground plan) of (x, z) at host time t, judged at host time `now`?
    // { ok, why, d }: why is 'late' (beyond MAX_REWIND), 'unknown' (no history then) or 'far'
    check(id, t, x, z, reach, now) {
        if (!(now - t <= MAX_REWIND) || t > now + 250) return { ok: false, why: 'late', d: -1 };
        const o = this._o || (this._o = { x: 0, y: 0, z: 0 });
        if (!this.at(id, t, o)) return { ok: false, why: 'unknown', d: -1 };
        const d = Math.hypot(o.x - x, o.z - z);
        return { ok: d <= reach, why: d <= reach ? '' : 'far', d };
    }
}
