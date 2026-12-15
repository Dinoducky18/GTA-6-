// Round 31 (multiplayer): smaller updates from the host (snapshot delta compression) and the most important first
// (priority by distance).
//
// The host sends each joiner, 10 or 15 times a second, the latest state of everyone near (players, AI players, and
// shared traffic cars). Round 30 sent every state in full. Now:
//
//   delta       every number is turned into a whole number (centimetres, thousandths), and only what CHANGED is sent,
//               as the difference from a state the joiner is known to have: the "baseline", the last update the joiner
//               confirmed ('A' acknowledgements on the fast channel). A car going straight at speed sends a few small
//               numbers instead of fifteen long ones. Because the baseline is always one the joiner confirmed, a lost
//               update costs nothing: the next one is built on an older baseline the joiner still has. When the joiner
//               has confirmed nothing recent, everything goes in full.
//   views       both ends keep, per update number, the "view": every entity's last whole-number state as of that update
//               (entities not in an update are carried over). The host keeps the views it sent (32), the joiner the views
//               it received (32); a difference is always taken against a view both have.
//   gone        an entity that left the joiner's area (a traffic car out of range) is listed once as gone.
//   priority    near entities are sent in every update, further ones in every second, third or sixth (by distance to
//               that joiner), players at least every fourth; at most `budget` entities in one update, nearest first.
//
// The wire format (fast channel, JSON, checked by net/protocol.js checkDelta):
//   ['D', seq, base, gone, looks, entry, entry, ...]
//     seq   this update's number;  base: the view it is a difference from (-1: none, all in full)
//     gone  [id, ...];  looks: { id: [kind, colour] } for shared traffic cars new to the joiner (else 0)
//     entry [id, -1, q0, q1, ...]       in full
//           [id, mask, d, d, ...]       bit i of mask set: field i changed by d (the next number)
// q (whole numbers): [t, mode, ...]: mode 0 on foot, 1 driving, 2 passenger, 3 a traffic car (net/interp.js stateOf).

export const VIEWS = 32;

// Each mode's fields after [t, mode], with their scales (value = whole / scale)
const SCALE = {
    0: [100, 100, 100, 1000, 100, 100, 1],                                // x y z yaw speed vy flags
    1: [100, 100, 100, 1000, 1000, 1000, 1000, 100, 1000, 1, 1000],      // x y z qx qy qz qw speed steer flags damage
    2: [1],                                                               // driver
    3: [100, 100, 1000, 100, 1],                                          // x z yaw speed flags
};
export const FIELDS = { 0: 9, 1: 13, 2: 3, 3: 7 };

// An 's' array (['s', id, t, mode, ...]) -> whole numbers [t, mode, ...]
export function quantize(m) {
    const mode = m[3], sc = SCALE[mode];
    if (!sc) return null;
    const q = [Math.round(m[2]), mode];
    for (let i = 0; i < sc.length; i++) q.push(Math.round(m[4 + i] * sc[i]));
    return q;
}
// whole numbers -> an 's' array for entity id
export function dequantize(id, q) {
    const mode = q[1], sc = SCALE[mode];
    const m = ['s', id, q[0], mode];
    for (let i = 0; i < sc.length; i++) m.push(sc[i] === 1 ? q[2 + i] : q[2 + i] / sc[i]);
    return m;
}

// How often an entity this far away is sent (every n-th update)
export function every(d, player) {
    const n = d < 60 ? 1 : d < 150 ? 2 : d < 400 ? 3 : 6;
    return player ? Math.min(n, 4) : n;
}

// ------------------------------------------------------------------ the host's side, one per joiner
export class DeltaOut {
    constructor(budget = 40) {
        this.seq = 0;
        this.views = new Map();      // seq -> Map(id -> { q, look })
        this.acked = -1;
        this.budget = budget;
        this.tick = 0;
        this.stats = { msgs: 0, bytes: 0, full: 0, delta: 0, fullBytesEst: 0 };
    }
    ack(seq) {
        if (!(seq > this.acked) || !this.views.has(seq)) return;
        this.acked = seq;
        for (const k of this.views.keys()) if (k < seq) this.views.delete(k);
    }

    // rows: Map(id -> { q, look?, x, z, player, dirty }) of everything this joiner may get; at: the joiner's place {x, z}
    // or null; interest: Set of ids in the joiner's area (anything in the base view and not in it is gone).
    // Returns the message (an array), or null when there is nothing to say.
    encode(rows, at, interest) {
        this.tick++;
        const baseSeq = this.views.has(this.acked) ? this.acked : -1;
        const base = baseSeq >= 0 ? this.views.get(baseSeq) : null;
        // what goes in: what changed since the base, by priority, nearest first, within the budget
        const want = [];
        for (const [id, r] of rows) {
            if (!interest.has(id)) continue;
            const b = base && base.get(id);
            if (b && same(b.q, r.q)) continue;
            const d = at ? Math.hypot(r.x - at.x, r.z - at.z) : 0;
            // (new to the joiner, or a player: never held back long; otherwise by distance)
            const n = !b ? 1 : every(d, r.player);
            if ((this.tick + id) % n !== 0 && !r.must) continue;
            want.push({ id, r, b, d: r.player ? d * 0.5 : d });
        }
        want.sort((a, b) => a.d - b.d);
        if (want.length > this.budget) want.length = this.budget;
        const gone = [];
        if (base) for (const id of base.keys()) if (!interest.has(id) || !rows.has(id)) gone.push(id);
        if (!want.length && !gone.length) return null;
        const seq = ++this.seq;
        const view = new Map(base || []);
        for (const id of gone) view.delete(id);
        let looks = 0;
        const msg = ['D', seq, baseSeq, gone, 0];
        for (const { id, r, b } of want) {
            if (b && b.q.length === r.q.length && b.q[1] === r.q[1]) {
                const e = [id, 0];
                let mask = 0;
                for (let i = 0; i < r.q.length; i++) if (r.q[i] !== b.q[i]) { mask |= 1 << i; e.push(r.q[i] - b.q[i]); }
                e[1] = mask;
                msg.push(e);
                this.stats.delta++;
            } else {
                msg.push([id, -1, ...r.q]);
                this.stats.full++;
                if (r.look && !(b && b.look)) { looks = looks || {}; looks[id] = r.look; }
            }
            view.set(id, { q: r.q, look: r.look || (b && b.look) || null });
        }
        msg[4] = looks;
        this.views.set(seq, view);
        if (this.views.size > VIEWS) for (const k of this.views.keys()) if (k !== this.acked) { this.views.delete(k); break; }
        this.stats.msgs++;
        return msg;
    }
}
const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

// ------------------------------------------------------------------ the joiner's side
export class DeltaIn {
    constructor() { this.views = new Map(); this.latest = -1; this.got = 0; this.missing = 0; this.lastSeq = -1; }
    // m: a checked 'D' message. Returns { rows: [[id, q, look]], gone: [id] } or null (its base is unknown here).
    decode(m) {
        const seq = m[1], baseSeq = m[2], gone = m[3], looks = m[4] || null;
        const base = baseSeq >= 0 ? this.views.get(baseSeq) : null;
        if (baseSeq >= 0 && !base) return null;
        if (this.views.has(seq)) return null;      // (a repeat)
        const view = new Map(base || []);
        for (const id of gone) view.delete(id);
        const rows = [];
        for (let i = 5; i < m.length; i++) {
            const e = m[i], id = e[0];
            let q;
            if (e[1] === -1) q = e.slice(2);
            else {
                const b = view.get(id);
                if (!b) continue;
                q = b.q.slice();
                let k = 2;
                for (let f = 0; f < q.length; f++) if (e[1] & (1 << f)) q[f] += e[k++];
            }
            const look = (looks && looks[id]) || (view.get(id) && view.get(id).look) || null;
            view.set(id, { q, look });
            rows.push([id, q, look]);
        }
        this.views.set(seq, view);
        if (this.views.size > VIEWS) this.views.delete(this.views.keys().next().value);
        // (the share lost on the way: gaps in the numbers)
        if (seq > this.lastSeq) { if (this.lastSeq >= 0) this.missing += Math.max(0, seq - this.lastSeq - 1); this.lastSeq = seq; }
        this.got++;
        if (seq > this.latest) this.latest = seq;
        return { rows, gone };
    }
}
