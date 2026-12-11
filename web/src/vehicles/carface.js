// The two faces of a car: lamps, grilles, intakes, plates, badges and lettering, laid on
// the nose and the tail whatever shape those have. A face is a list of
//
//   [type, a0, a1, v0, v1, opts]
//
// a0..a1 is the span across the car as a share of half its width (mirrored; with opts.c
// it runs from -a1 to a1), v0..v1 the height as a share of the face (0 its lower edge, 1
// the bonnet's leading edge or the boot's rear edge; opts.h: a share of the car's height).
//
// Types: head, main, drl, fog, ind (front lamps); tail, brake, rind, rev, rfog (rear);
// grille, intake, black, gloss, chrome, body (panels); plate, script, badge; glow.
//
// Shape: up (the outer end is raised by so many metres), taper / tin (height of the outer
// / inner end as a share), sx (the top leans outwards), round (0 square .. 1 an ellipse),
// r (a circle as tall as the span), tp (a centred piece: width of the top as a share of the
// bottom), hexg (a centred piece: narrower at top and bottom), n and gap (split into n).
// Lamps: eyes (projector units inside a headlamp), dome (a lens that stands proud in a
// chrome ring), bezel ('chrome' | 'black' | 'body' | false), d (the design the shader
// draws: see carmaterial.js); top (a dark piece laid over what is listed before it). Grilles: pat ('bars', 'slats', 'mesh', 'hex', 'egg',
// 'dots'), frame ('chrome' | 'black' | 'body') and fw (its width in metres).

import * as THREE from 'three';
import { part } from '../core/geom.js';
import { LAMPK, code, PAINT, CHROME, TRIM, GLOSSBLK, hexCol } from './carkit.js';
import { nameRect, PLATE_RECT } from './cardecals.js';

const LENS = (kind, d = 0) => [0, 0.07, 0.5, code(kind, d)];
const PATS = { bars: 0, slats: 1, mesh: 2, hex: 3, egg: 4, dots: 5 };
// type -> colour, material, uv ('m' metres, 'n' 0..1), whether it is a lamp that can break
const TYPES = {
    head: [0xf2f0e8, LENS(LAMPK.HEAD), 'm', 1], main: [0xf2f0e8, LENS(LAMPK.MAIN), 'm', 1], drl: [0xffffff, LENS(LAMPK.DRL, 2), 'm', 1], fog: [0xe8e4d4, LENS(LAMPK.FOG), 'm', 1],
    ind: [0xff9a14, LENS(LAMPK.IND), 'm', 1], tail: [0xa00a06, LENS(LAMPK.TAIL), 'm', 1], brake: [0xa00a06, LENS(LAMPK.BRAKE), 'm', 1], rind: [0xff7010, LENS(LAMPK.IND), 'm', 1],
    rev: [0xf0f0f0, LENS(LAMPK.REV), 'm', 1], rfog: [0xb00a06, LENS(LAMPK.FOG), 'm', 1], side: [0xff9a14, LENS(LAMPK.SIDE), 'm', 1],
    grille: [0x1c1d20, [0, 0.4, 0.5, code(LAMPK.GRILLE, 0)], 'm', 0], intake: [0x101012, [0, 0.5, 0.3, code(LAMPK.GRILLE, 2)], 'm', 0],
    black: [0x0b0b0d, [0, 0.5, 0.15, 0], 'm', 0], gloss: [0x060607, GLOSSBLK, 'm', 0], chrome: [0xdadde2, CHROME, 'm', 0], body: [0xffffff, PAINT, 'm', 0],
    plate: [0xffffff, [0, 0.45, 0, LAMPK.PLATE], 'n', 0], script: [0xd8dade, [0, 0.3, 0.6, LAMPK.DECAL], 'n', 0], badge: [0xd0d4d8, CHROME, 'n', 0],
    glow: [0xffb030, [0, 0.4, 0, LAMPK.GLOW], 'm', 0],
};
const DARK_FIRST = /black|gloss|grille|intake|body|chrome/;
const lerp = (a, b, t) => a + (b - a) * t;

export function addFaces(ctx) {
    const { P, S, full, lod } = ctx, { xMid, L } = S;
    const hwF = S.half(0) + S.flare, hwR = S.half(L) + S.flare;
    let layer = 0;
    // a point of the face (signed share across, height) on the body, with a little clearance later
    const P3 = (front, a, y) => {
        const hw = front ? hwF : hwR, lat = Math.min(Math.abs(a), 1.02) * hw;
        const wrap = 0.5;
        // above or below the face (a lamp on the wing top, a chin): keep to the nearest height the face has
        const yc = Math.min(Math.max(y, (front ? S.bot(0.3) : S.bot(L - 0.3)) + 0.004), (front ? S.top(wrap) : S.top(L - wrap)) - 0.004);
        let d = ctx.depth(front, lat, yc), l2 = lat;
        if (P.body && (d === null || d > 0.3)) {
            // (round 28) past the side of a car with its own body: the point slides in to the side at a moderate depth, not half a
            // metre back (which folded the outer end of a lamp into long shards)
            const la = ctx.latAt(front ? 0.3 : L - 0.3, yc);
            l2 = la > 0 ? Math.min(lat, la - 0.004) : lat;
            d = ctx.depth(front, l2, yc) ?? 0.3;
        } else if (d === null || d > wrap) { d = wrap; const la = ctx.latAt(front ? wrap : L - wrap, yc); l2 = la > 0 ? Math.min(lat, la) : lat; }
        y = yc;
        return [Math.sign(a || 1) * l2, y, front ? xMid - d : xMid - L + d];
    };
    ctx.faceAt = P3;
    // one piece: a grid over (u, v), shaped by the options. extra.border (metres) adds a rim
    // of its own colour round it in the same mesh (a lamp's housing, a grille's frame).
    const patch = (front, bucket, type, a0, a1, y0, y1, o, s, extra = {}) => {
        const T = TYPES[type], hw = front ? hwF : hwR;
        const col = hexCol(extra.col ?? o.col ?? T[0]);
        const mat = extra.mat || T[1];
        // (round 28) on a car with its own (denser, more curved) body the pieces stand a little further off and are finer, so the
        // skin does not show through between their points
        const off = (P.body ? 0.007 : 0.004) + layer * 0.003 + (extra.lift || 0);
        const want = front ? 1 : -1;
        const centred = s === 0;
        let rd = o.round || 0;
        if (o.r) {      // a circle: as wide as it is tall
            const R = (y1 - y0) / 2, ca = (a0 + a1) / 2;
            a0 = ca - R / hw; a1 = ca + R / hw; rd = 1;
        }
        const wM = (centred ? a1 * 2 : a1 - a0) * hw, hM = y1 - y0;
        const lamp = T[3];
        const cell = full ? (lamp ? (P.body ? 0.02 : 0.032) : (P.body ? 0.03 : 0.045)) : 0.2;
        const nu = Math.max(rd > 0.3 ? (full ? 8 : 4) : 1, Math.ceil(wM / cell)), nv = Math.max(rd > 0.3 ? (full ? 6 : 3) : full ? 2 : 1, Math.ceil(hM / (full ? 0.05 : 0.3)));
        const uvRect = extra.uv;      // [u0, v0, u1, v1] for decals
        const bw = full ? extra.border || 0 : 0, nb = bw ? 1 : 0;
        const ac = centred ? 0 : (a0 + a1) / 2, yc = (y0 + y1) / 2 + (o.up || 0) * 0.5;
        const pts = [];
        for (let j = -nb; j <= nv + nb; j++) {
            const row = [];
            for (let i = -nb; i <= nu + nb; i++) {
                const ci = Math.min(nu, Math.max(0, i)), cj = Math.min(nv, Math.max(0, j));
                let U = (ci / nu) * 2 - 1, V = (cj / nv) * 2 - 1;
                if (rd) { const u2 = U * Math.sqrt(1 - rd * V * V / 2), v2 = V * Math.sqrt(1 - rd * U * U / 2); U = u2; V = v2; }
                let wk = 1;
                if (o.tp !== undefined) wk *= lerp(1, o.tp, (V + 1) / 2);
                if (o.hexg) wk *= 1 - o.hexg * Math.abs(V);
                let a, ur;
                if (centred) { a = a1 * U * wk; ur = Math.abs(U); } else { const uu = (U * wk + 1) / 2; a = a0 + (a1 - a0) * uu; ur = uu; }
                const hh = hM / 2 * lerp(o.tin ?? 1, o.taper ?? 1, ur);
                let y = (y0 + y1) / 2 + (o.up || 0) * ur + V * hh;
                if (o.sx) a += o.sx * (V + 1) / 2 * (centred ? Math.sign(U) : 1);
                const rim = i !== ci || j !== cj;
                if (rim) {
                    // the rim: outwards from the edge by its width
                    const round = rd > 0.5;
                    const dx = round ? (a - ac) * hw : (i - ci), dy = round ? y - yc : (j - cj);
                    const l = Math.hypot(dx, dy) || 1, k = round ? 1 : Math.SQRT2 * Math.max(Math.abs(dx), Math.abs(dy)) / l;
                    a += dx / l * bw / hw * k; y += dy / l * bw * k;
                }
                const p = P3(front, (centred ? 1 : s) * a, y);
                p.rim = rim;
                if (uvRect) {
                    // lettering reads from the reader's left: standing in front of the car that is its -x side,
                    // behind it its +x side (round 20: this was the wrong way round, so plates and names read mirrored)
                    const ax = (centred ? a : s * a), lo2 = centred ? -a1 : Math.min(s * a0, s * a1), hi2 = centred ? a1 : Math.max(s * a0, s * a1);
                    const f = (ax - lo2) / (hi2 - lo2);
                    p.u = lerp(uvRect[0], uvRect[2], front ? f : 1 - f); p.w = lerp(uvRect[1], uvRect[3], (V + 1) / 2);
                }
                else if (T[2] === 'n' || extra.radial) { p.u = (U + 1) / 2; p.w = (V + 1) / 2; }
                else { p.u = (centred ? a + a1 : a - a0) * hw; p.w = y - y0; }
                row.push(p);
            }
            pts.push(row);
        }
        // one normal per grid point, from its neighbours, so the piece is a single smooth skin
        const R = pts.length, Cn = pts[0].length, side = centred ? 0 : s;
        for (let r = 0; r < R; r++) for (let c = 0; c < Cn; c++) {
            const a = pts[r][Math.max(0, c - 1)], b = pts[r][Math.min(Cn - 1, c + 1)], d = pts[Math.max(0, r - 1)][c], e = pts[Math.min(R - 1, r + 1)][c];
            const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [e[0] - d[0], e[1] - d[1], e[2] - d[2]];
            let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const l = Math.hypot(n[0], n[1], n[2]);
            n = l < 1e-10 ? [0, 0, want] : [n[0] / l, n[1] / l, n[2] / l];
            if (n[2] * want + n[0] * side * 0.6 + n[1] * 0.15 < 0) n = [-n[0], -n[1], -n[2]];
            pts[r][c].n = n;
        }
        const start = bucket.count;
        const bcol = extra.bcol || [0.012, 0.012, 0.014], bmat = extra.bmat || GLOSSBLK;
        const tri = (A, Bq, Cq, rim) => {
            const e1 = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], e2 = [Cq[0] - A[0], Cq[1] - A[1], Cq[2] - A[2]];
            const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
            if (Math.hypot(n[0], n[1], n[2]) < 1e-10) return;
            const flip = n[0] * A.n[0] + n[1] * A.n[1] + n[2] * A.n[2] < 0;
            for (const p of flip ? [A, Cq, Bq] : [A, Bq, Cq]) bucket.v(p[0] + p.n[0] * off, p[1] + p.n[1] * off, p[2] + p.n[2] * off, p.n[0], p.n[1], p.n[2], rim ? bcol : col, rim ? bmat : mat, p.u, p.w);
        };
        for (let r = 0; r < R - 1; r++) for (let c = 0; c < Cn - 1; c++) {
            const rim = pts[r][c].rim || pts[r][c + 1].rim || pts[r + 1][c].rim || pts[r + 1][c + 1].rim;
            tri(pts[r][c], pts[r][c + 1], pts[r + 1][c], rim); tri(pts[r + 1][c], pts[r][c + 1], pts[r + 1][c + 1], rim);
        }
        const mid = pts[R >> 1][Cn >> 1];
        return { start, count: bucket.count - start, pos: [mid[0], mid[1], mid[2]], n: mid.n };
    };
    ctx.facePatch = patch;
    ctx.faceLayer = (v) => { layer = v; };      // (round 20: cardetail.js lays its pieces over the face's own)

    // (round 28) a car with its own body has a tight radius where the face turns into the bonnet (or the boot): its face is
    // laid below that turn, or the top of a lamp folded over it and the skin showed through
    const lipK = P.body ? 0.035 : 0;
    const spanOf = { true: [S.sill + (P.chin ?? 0.02), P.noseH - lipK], false: [S.sill + (P.diff ?? 0.07), S.knee - lipK] };
    ctx.faceSpan = spanOf;      // (cardetail.js lays its pieces on the same span)
    for (const [front, list] of [[true, P.F || []], [false, P.R || []]]) {
        layer = 0;
        const [lo, hi] = spanOf[front], hw = front ? hwF : hwR;
        const bumpTop = front ? S.bumpTopF : S.bumpTopR;
        // dark pieces first, so that lamps lie on them
        const order = list.slice().sort((a, b) => (DARK_FIRST.test(a[0]) && !(a[5] && a[5].top) ? 0 : 1) - (DARK_FIRST.test(b[0]) && !(b[5] && b[5].top) ? 0 : 1));      // (round 26: opts.top keeps a dark piece over the lamps, as the centre of a ring of light)
        let scripted = false;
        for (const [type, a0, a1, r0, r1, o = {}] of order) {
            if (!TYPES[type] || a1 <= a0) continue;
            let y0 = o.h ? r0 * P.H : lo + r0 * (hi - lo), y1 = o.h ? r1 * P.H : lo + r1 * (hi - lo);
            if (type === 'plate') { const hh = (o.c ? a1 * 2 : a1 - a0) * hw / 4 / 2, m = (y0 + y1) / 2; y0 = m - hh; y1 = m + hh; }      // a plate keeps its proportions (4 to 1)
            if (lod === 1 && (type === 'chrome' || type === 'fog' || type === 'drl' || type === 'script' || type === 'badge' || type === 'side')) continue;
            const mid = (y0 + y1) / 2;
            const panel = !full ? 'shell' : o.on ? o.on : mid < bumpTop ? (front ? 'bumperF' : 'bumperR') : (!front && (P.boot === 'tailgate' || ((P.boot === 'hatch' || P.boot === 'lid') && a1 < 0.5 && !/tail|rind|brake/.test(type)))) ? 'boot' : 'shell';
            if (full && !ctx.B[panel]) ctx.bk(panel);
            const bucket = ctx.bk(panel).rest;
            const T = TYPES[type];
            // slots: a row of upright openings right across (seven on a Jeep)
            const slots = o.slots || 0;
            const sides = slots ? [1] : o.c ? [0] : o.one ? [o.one] : [1, -1];
            const segs = slots || (o.n && !o.eyes ? o.n : 1), gap = o.gap ?? (slots ? 0.34 : 0.25);
            for (const s of sides) for (let q = 0; q < segs; q++) {
                let b0 = segs > 1 ? a0 + (a1 - a0) * (q / segs) : a0, b1 = segs > 1 ? a0 + (a1 - a0) * ((q + 1 - gap) / segs) : a1;
                if (slots) { const w = 2 * a1 / slots; b0 = -a1 + w * (q + gap / 2); b1 = -a1 + w * (q + 1 - gap / 2); }
                const extra = {};
                if (type === 'ind' || type === 'rind') extra.mat = [T[1][0], T[1][1], T[1][2], code(s > 0 ? LAMPK.IND_L : s < 0 ? LAMPK.IND_R : LAMPK.IND)];
                if (o.d !== undefined && T[3]) extra.mat = [T[1][0], T[1][1], T[1][2], (extra.mat ? extra.mat[3] % 32 : T[1][3] % 32) + 32 * o.d];
                if (type === 'grille' || type === 'intake') extra.mat = [T[1][0], T[1][1], T[1][2], code(LAMPK.GRILLE, PATS[o.pat] ?? (type === 'intake' ? 2 : 0))];
                if (type === 'plate') extra.uv = PLATE_RECT;
                if (type === 'script') { extra.uv = nameRect(o.text === 'make' ? P.make : o.text || P.script || P.model); if (!extra.uv) continue; scripted = true; }
                // a housing round a lamp, a frame round a grille: a rim in the same mesh
                const bez = o.bezel ?? (T[3] && !o.dome ? 'black' : o.frame);
                if (bez) {
                    extra.border = o.fw ?? (T[3] ? 0.007 : 0.014);
                    if (bez === 'chrome') { extra.bcol = [0.82, 0.84, 0.86]; extra.bmat = CHROME; } else if (bez === 'body') { extra.bcol = [1, 1, 1]; extra.bmat = PAINT; }
                }
                const r = patch(front, bucket, type, b0, b1, y0, y1, o, s, extra);
                if (T[3]) ctx.lampRanges.push({ panel, start: r.start, count: r.count, kind: (extra.mat || T[1])[3] % 32, pos: ctx.W3(r.pos), front });
                // projector units inside a headlamp
                if (o.eyes && full) {
                    layer++;
                    const n = o.eyes, R = (y1 - y0) * (o.eyeR ?? 0.36);
                    for (let e = 0; e < n; e++) {
                        const f = (e + 0.5) / n, ca = lerp(b0, b1, lerp(0.14, 0.86, f)), cy = (y0 + y1) / 2 + (o.up || 0) * f;
                        const kind = e === 0 && n > 1 ? LAMPK.MAIN : LAMPK.HEAD;
                        const rr = patch(front, bucket, 'head', ca - R / hw, ca + R / hw, cy - R, cy + R, { round: 1 }, s || 1, { mat: [0, 0.05, 0.6, code(kind, 1)], radial: true, lift: 0.004 });
                        ctx.lampRanges.push({ panel, start: rr.start, count: rr.count, kind, pos: ctx.W3(rr.pos), front });
                        if (o.c) { const r2 = patch(front, bucket, 'head', ca - R / hw, ca + R / hw, cy - R, cy + R, { round: 1 }, -1, { mat: [0, 0.05, 0.6, code(kind, 1)], radial: true, lift: 0.004 }); ctx.lampRanges.push({ panel, start: r2.start, count: r2.count, kind, pos: ctx.W3(r2.pos), front }); }
                    }
                    layer--;
                }
                // a lens that stands proud of the body in a chrome ring (old round lamps)
                if (o.dome && full) {
                    const R = (y1 - y0) / 2, c = r.pos, n = r.n;
                    const q4 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n[0], n[1], n[2]));
                    const e = new THREE.Euler().setFromQuaternion(q4);
                    const ring = new THREE.TorusGeometry(R * 1.03, R * 0.1, 6, 20);
                    bucket.geo(part(ring, o.dome === 'body' ? 0xffffff : 0xd8dce0, c[0] + n[0] * 0.012, c[1] + n[1] * 0.012, c[2] + n[2] * 0.012, e.x, e.y, e.z, o.dome === 'body' ? PAINT : CHROME));
                }
            }
            layer++;
            if (type === 'head' && ctx.headY === undefined) ctx.headY = mid;
            if (type === 'tail' && ctx.tailY === undefined) ctx.tailY = mid;
            if (type === 'plate' && !front) { const p = P3(false, 0, mid); ctx.plateAt = ctx.W3([0, mid, p[2] - 0.012]); }
        }
        // the model's name on the tail, the maker's on the other side, unless the tail has its own
        if (!front && full && !scripted && P.script !== false) {
            const v0 = P.scriptV ?? 0.47, a = P.scriptA ?? 0.34, hM = P.scriptH ?? 0.036;
            const y0 = lo + v0 * (hi - lo);
            const panel = P.boot === 'tailgate' || P.boot === 'hatch' || P.boot === 'lid' ? 'boot' : 'shell';
            if (ctx.B[panel] || panel === 'shell') {
                const bucket = ctx.bk(panel).rest;
                const r1 = nameRect(P.script || P.model), r2 = nameRect(P.make);
                // the model's name on the right as you stand behind the car, the maker's on the left
                if (r1) { const w = Math.min(0.5, hM * r1.aspect / hw); patch(false, bucket, 'script', Math.min(a, 0.96 - w), Math.min(a, 0.96 - w) + w, y0, y0 + hM, {}, -1, { uv: r1 }); }
                if (r2) { const w = Math.min(0.5, hM * r2.aspect / hw); patch(false, bucket, 'script', Math.min(a, 0.96 - w), Math.min(a, 0.96 - w) + w, y0, y0 + hM, {}, 1, { uv: r2 }); }
            }
        }
    }
    void TRIM;
}
