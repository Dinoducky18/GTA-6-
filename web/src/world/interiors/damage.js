// What has happened to a building, in a form small enough to keep for hundreds of them:
// for every wall section (a bay of a storey on one face) how much it can still take,
// which of its panes are broken and how much soot is on it; for every storey which
// pieces of the floor above it are left; and how many storeys still stand.
//
// The wall sections come from the same layout the facade shader draws (layout.js), so
// a hole is exactly a bay wide and a storey high.

import { faceCells, partStoreys, WALL_T } from './layout.js';

// The sections of every part of a building: B.lay = { parts: [{ st, faces: [{ Wf, rows: [{ start, cells }] }], n }], total }
export function layoutOf(B) {
    if (B.lay) return B.lay;
    const lay = { parts: [], total: 0 };
    for (let k = 0; k < B.parts.length; k++) {
        const p = B.parts[k], b = p.b;
        const st = p.storeys || partStoreys(b);
        const part = { st, faces: [], start: lay.total };
        for (let f = 0; f < 4; f++) {
            const rows = [];
            for (let s = 0; s < st.length; s++) {
                // (the sections of a storey are only worked out when somebody asks for them: a tower has thousands)
                let cells = null, n;
                if (k === 0 && s === 0 && B.faceCells0) { cells = B.faceCells0[f]; n = cells.length; } else if (s > 0 && !st[s].shop && !st[s - 1].shop) n = rows[s - 1].n;
                else { cells = faceCells(b, f, st[s]); n = cells.length; }
                rows.push(new Row(lay.total, n, cells, b, f, st[s]));
                lay.total += n;
            }
            part.faces.push({ Wf: f === 0 || f === 2 ? b.w : b.d, rows });
        }
        lay.parts.push(part);
    }
    // the real doors take over their bay's opening
    for (const d of B.doors) {
        const cell = lay.parts[0].faces[d.f].rows[0].cells[d.cell];
        if (!cell) continue;
        let op = cell.ops.find((o) => (o.kind === 'door' || o.kind === 'roller') && Math.abs(o.a0 - d.a0) < 0.01);
        if (!op) {
            // a window bay turned into a doorway, or a door cut into a blank wall
            cell.ops = cell.ops.filter((o) => o.a1 < d.a0 || o.a0 > d.a1);
            op = { a0: d.a0, a1: d.a1, y0: d.y0, y1: d.y1, kind: 'door' };
            cell.ops.push(op);
            cell.ops.sort((x, y) => x.a0 - y.a0);
            if (d.kind === 'slide') {
                // hangar doors are wider than a bay: the bays they cross are open below the lintel
                const rows = lay.parts[0].faces[d.f].rows[0].cells;
                for (const c of rows) if (c !== cell && c.a1 > d.a0 && c.a0 < d.a1) { c.ops = [{ a0: Math.max(c.a0, d.a0), a1: Math.min(c.a1, d.a1), y0: d.y0, y1: d.y1, kind: 'door', door: d, part: true }]; }
                op.a0 = Math.max(cell.a0, d.a0); op.a1 = Math.min(cell.a1, d.a1);
            }
        }
        op.y0 = d.y0;
        op.door = d;
    }
    B.lay = lay;
    return lay;
}

class Row {
    constructor(start, n, cells, b, f, st) { this.start = start; this.n = n; this._c = cells; this.b = b; this.f = f; this.st = st; }
    get cells() { return this._c || (this._c = faceCells(this.b, this.f, this.st)); }
}

// The grid of floor pieces over storey s (the ceiling of s, the floor of s + 1).
export function slabGrid(B, s) {
    const st = B.storeys[s], p = B.parts[st.part];
    const x0 = p.x0 + WALL_T, x1 = p.x1 - WALL_T, z0 = p.z0 + WALL_T, z1 = p.z1 - WALL_T;
    const gx = Math.max(1, Math.min(14, Math.round((x1 - x0) / 3.2))), gz = Math.max(1, Math.min(14, Math.round((z1 - z0) / 3.2)));
    return { x0, x1, z0, z1, gx, gz, cw: (x1 - x0) / gx, cd: (z1 - z0) / gz };
}

export class Damage {
    constructor(B) {
        const lay = layoutOf(B);
        this.id = B.id;
        this.hp = new Uint8Array(lay.total).fill(255);
        this.glass = new Uint8Array(lay.total);       // bit i: pane i of the section is broken
        this.soot = new Uint8Array(lay.total);
        // what carries the storeys above: for a shop front that is not its glass and frame (hp) but the piers and
        // the beam over it, which take what the building's own walls take
        this.str = new Uint8Array(lay.total).fill(255);
        this.slabs = new Array(B.storeys.length).fill(null);      // Uint8Array(gx * gz), 1 where the floor is left
        this.cut = -1;            // storeys still standing (-1: all of them)
        this.ruin = false;
        this.fires = [];          // { s, i, j, t, heat } burning floor cells
        this.burnt = new Set();   // storey * 1024 + j * 32 + i: burnt out
        this.gone = 0; this.broken = 0;
        this.total = lay.total;
        this.mine = false;        // the player did it
        this.t = 0;               // when it last changed
        this.rev = 0;             // bumps on every change (what is drawn follows it)
    }

    slab(B, s, make) {
        let a = this.slabs[s];
        if (!a && make) { const g = slabGrid(B, s); a = this.slabs[s] = new Uint8Array(g.gx * g.gz).fill(1); }
        return a;
    }

    // Storeys of part k still standing.
    left(B, k) {
        const p = B.parts[k], n = p.storeys ? p.storeys.length : (B.lay.parts[k].st.length);
        if (this.cut < 0) return n;
        if (p.s0 === undefined) return 0;      // a crown: stands only while everything under it does
        return Math.max(0, Math.min(n, this.cut - p.s0));
    }

    health() { return this.ruin ? 0 : Math.max(0, 1 - (this.gone + this.broken * 0.08) / Math.max(1, this.total) - (this.cut >= 0 ? 0.5 : 0)); }
}
