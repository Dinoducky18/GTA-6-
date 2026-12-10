// What is hung on a car body: mirrors, door handles, wipers, aerials, roof rails, the
// fuel flap, exhaust tips, tow hooks, mud flaps, bumper bars, wings that stand apart
// from the body, spoilers, splitters, light bars, and the bodies of trucks.

import * as THREE from 'three';
import { part, merge, box, cyl } from '../core/geom.js';
import { LAMPK, code, PAINT, TRIM, CHROME, RUBBER, GLOSSBLK, STEEL, PLASTIC, hexCol, tube, C_LINE } from './carkit.js';
import { nameRect } from './cardecals.js';
import { CITYMAP, CITY_DEF } from '../data/cities/index.js';
// (round 21) a city's police stripes: the second and third colours of data/cities/<id>.js colors.police (see carbody.js)
const CITY_STRIPES = CITYMAP && CITY_DEF.colors && Array.isArray(CITY_DEF.colors.police) && CITY_DEF.colors.police.length >= 3 ? CITY_DEF.colors.police.slice(1, 3).map((c) => hexCol(parseInt(String(c).replace('#', ''), 16))) : null;

const sphere = new THREE.SphereGeometry(0.5, 10, 7);

export function addFittings(ctx) {
    const { P, S, full, lod } = ctx, { xMid, L, cowlX, roofX0, roofX1, rwX } = S;
    const zOf = (x) => xMid - x;
    const shell = ctx.bk('shell').rest;
    const add = (panel, g) => ctx.bk(full && ctx.B[panel] ? panel : 'shell').rest.geo(g);
    const bodyPaint = P.police ? [0, 0.28, 0.4, 0] : P.steel ? [0, 0.3, 0.95, 0] : PAINT;
    const bodyCol = P.police ? 0x0b0c0e : P.steel ? 0x9a9c9f : 0xffffff;
    const old = (P.year || 2018) < 1990, modern = (P.year || 2018) >= 2008;

    // ---------------------------------------------------------------- mirrors
    {
        const mx = Math.max(cowlX + 0.12, S.dloF + 0.03), my = S.belt(mx) + 0.075;
        const big = P.style === 'van' || P.style === 'bus' || P.style === 'truck' || P.mirrors === 'big';
        for (const s of [1, -1]) {
            if (P.mirrors === false || (old && P.mirrors !== 'both' && s < 0 && P.style !== 'van')) { if (s < 0) continue; }
            const lat = ctx.latAt(mx, S.belt(mx) - 0.02);
            const name = 'mirror' + (s > 0 ? 'L' : 'R');
            const g = [];
            if (big) {
                // a tall mirror on two arms
                const x0 = s * (lat + 0.02), x1 = s * (lat + 0.26), y = my + 0.22;
                g.push(tube([[x0, y + 0.16, zOf(mx)], [x1, y + 0.16, zOf(mx) + 0.02]], 0.012, 5, 0x0b0b0d, TRIM), tube([[x0, y - 0.16, zOf(mx)], [x1, y - 0.16, zOf(mx) + 0.02]], 0.012, 5, 0x0b0b0d, TRIM));
                g.push(box(0.16, 0.4, 0.07, 0x0b0b0d, x1, y, zOf(mx) + 0.03, TRIM));
                if (full) g.push(box(0.14, 0.36, 0.008, 0xbfc8d0, x1, y, zOf(mx) - 0.008, CHROME));
            } else if (old || P.mirrors === 'chrome') {
                // a small round chrome mirror on a stalk
                g.push(tube([[s * (lat - 0.01), my - 0.05, zOf(mx)], [s * (lat + 0.07), my + 0.01, zOf(mx) + 0.01]], 0.009, 5, 0xd8dce0, CHROME));
                g.push(part(sphere, 0xd8dce0, s * (lat + 0.1), my + 0.03, zOf(mx) + 0.02, 0, 0, 0, CHROME, 0.13, 0.1, 0.06));
                if (full) g.push(cyl(0.05, 0.006, 0xbfc8d0, s * (lat + 0.1), my + 0.03, zOf(mx) - 0.012, [0, 0.03, 1, 0], 10, Math.PI / 2));
            } else {
                // a housing in the body colour on a short foot, the glass set into its back
                const w = P.style === 'pickup' || P.style === 'suv' ? 0.22 : 0.19, h = w * 0.62, cx = s * (lat + 0.04 + w / 2);
                // the housing: a squashed, squared-off pod, deeper at the front, flat behind where the glass is
                const pod = new THREE.SphereGeometry(0.5, 10, 8);
                { const q = pod.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), sq = (v) => Math.sign(v) * Math.pow(Math.abs(v) * 2, 0.55) / 2; q.setXYZ(i, sq(x), sq(y), z > 0 ? z * 1.1 : Math.max(z, -0.14)); } pod.computeVertexNormals(); }
                const body = part(pod, P.mirrorBlack ? 0x08080a : bodyCol, cx, my + 0.01, zOf(mx) + 0.02, 0, 0, 0, P.mirrorBlack ? GLOSSBLK : bodyPaint, w, h, 0.13);
                g.push(body);
                {   // the foot, from the door's top edge up into the housing
                    const fy0 = S.belt(mx) - 0.02, fy1 = my - 0.01;
                    g.push(box(0.075, fy1 - fy0, 0.08, 0x0b0b0d, s * (lat + 0.035), (fy0 + fy1) / 2, zOf(mx) + 0.02, TRIM));
                }
                if (full) g.push(box(w * 0.86, h * 0.8, 0.004, 0xbfc8d0, cx, my + 0.01, zOf(mx) + 0.02 - 0.021, [0, 0.03, 1, 0]));
                if (full && modern) g.push(box(0.1, 0.012, 0.012, 0xff9a14, cx + s * 0.02, my + 0.005, zOf(mx) + 0.08, [0, 0.2, 0.2, code(s > 0 ? LAMPK.IND_L : LAMPK.IND_R)]));
            }
            if (full) { ctx.bk(name); }
            add(name, merge(g));
            ctx.extras[name] = [s * (lat + 0.1), my, zOf(mx)];
        }
    }
    // ---------------------------------------------------------------- door handles, locks, the fuel flap
    if (full) {
        for (let di = 0; di < S.doors.length; di++) for (const s of [1, -1]) {
            const d = S.doors[di], hx = d.x1 - 0.17, hy = S.belt(hx) - 0.085;
            const lat = ctx.latAt(hx, hy), name = (di === 0 ? 'doorF' : 'doorR') + (s > 0 ? 'L' : 'R');
            if (!ctx.B[name]) continue;
            if (P.flush) add(name, box(0.006, 0.026, 0.17, bodyCol, s * (lat + 0.004), hy, zOf(hx), bodyPaint));
            else if (old) {
                add(name, box(0.016, 0.02, 0.13, 0xd8dce0, s * (lat + 0.016), hy, zOf(hx), CHROME));
                add(name, cyl(0.014, 0.02, 0xd8dce0, s * (lat + 0.012), hy - 0.002, zOf(hx + 0.085), CHROME, 8, 0, 0, Math.PI / 2));
            } else {
                add(name, box(0.004, 0.05, 0.2, 0x050506, s * (lat + 0.003), hy, zOf(hx), [0, 0.6, 0, 0]));       // the recess behind the grip
                add(name, box(0.022, 0.024, 0.19, P.handleChrome ? 0xd8dce0 : bodyCol, s * (lat + 0.02), hy + 0.004, zOf(hx), P.handleChrome ? CHROME : bodyPaint));
            }
            // the lock: a cylinder under the handle on cars with keys
            if ((P.securityLevel || 3) <= 2 && di === 0) add(name, cyl(0.011, 0.008, 0xb8bcc0, s * (lat + 0.006), hy - 0.045, zOf(hx + 0.05), CHROME, 8, 0, 0, Math.PI / 2));
        }
        // fuel flap (or a charge port) on the left rear wing
        if (!P.box && !P.flat && P.style !== 'bus') {
            const fx = Math.min(L - 0.5, S.rax + S.archR + 0.16), fy = S.belt(fx) - 0.2, lat = ctx.latAt(fx, fy);
            if (lat > 0) {
                const q = [];
                for (const [dy, dz, h, w] of [[0.07, 0, 0.005, 0.15], [-0.07, 0, 0.005, 0.15], [0, 0.075, 0.14, 0.005], [0, -0.075, 0.14, 0.005]]) q.push(box(0.003, h, w, 0x040405, lat + 0.003, fy + dy, zOf(fx) + dz, TRIM));
                shell.geo(merge(q));
            }
        }
    }
    // ---------------------------------------------------------------- wipers and aerials
    if (full && P.style !== 'bus' && P.wipers !== false) {
        const wx = S.dloF + 0.02, sl = (S.top(wx + 0.3) - S.top(wx)) / 0.3;
        for (const [lat, len] of [[0.42, -0.55], [-0.12, -0.55]]) {
            const y0 = S.top(wx) + 0.014, a = [lat, y0, zOf(wx)], b = [lat + len * 0.93, y0 + 0.012 + Math.abs(len) * 0.055 * sl, zOf(wx + Math.abs(len) * 0.16)];
            shell.geo(tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.012, (a[2] + b[2]) / 2], b], 0.006, 4, 0x070708, TRIM));
            shell.geo(box(Math.abs(len) * 0.95, 0.012, 0.014, 0x050505, (a[0] + b[0]) / 2 + 0.01, (a[1] + b[1]) / 2 + 0.002, (a[2] + b[2]) / 2 - 0.012, RUBBER, 0, Math.atan2(b[2] - a[2], Math.abs(b[0] - a[0])) * Math.sign(len), 0));
        }
    }
    if (full && P.rearWiper) {
        const wx = S.twoBox ? Math.min(rwX - 0.05, L - 0.2) : rwX - 0.06, y = S.top(wx) + 0.014;
        ctx.bk(ctx.B.boot ? 'boot' : 'shell').rest.geo(box(0.36, 0.012, 0.016, 0x060606, 0.1, y, zOf(wx), RUBBER));
    }
    if (full && P.aerial !== false && P.style !== 'super' && P.cls !== 'super' && !P.softTop) {
        const kind = P.aerial || (modern ? 'fin' : 'mast');
        if (kind === 'fin') {
            const ax = Math.min(roofX1 - 0.12, L - 0.4), y = S.top(ax);
            // a shark fin: narrow, taller at the back, its nose sloping down to the roof
            const g = part(sphere, bodyCol, 0, y + 0.004, zOf(ax), -0.32, 0, 0, P.police ? GLOSSBLK : bodyPaint, 0.028, 0.06, 0.1);
            shell.geo(g);
        } else {
            const ax = old ? cowlX - 0.25 : roofX0 + 0.1, lat = old ? ctx.latAt(ax, S.top(ax) - 0.1) - 0.1 : 0.3, y = S.top(ax);
            shell.geo(tube([[-lat, y - 0.01, zOf(ax)], [-lat, y + 0.5, zOf(ax + 0.22)]], 0.003, 4, 0xb0b4b8, CHROME));
            shell.geo(cyl(0.011, 0.02, 0x0b0b0d, -lat, y, zOf(ax), TRIM, 6));
        }
    }
    // ---------------------------------------------------------------- exhaust tips
    const ey = P.exhaustY ?? S.sill + 0.045, er = P.exhaustR ?? 0.038;
    if (!lod) for (const a of P.exhaust || []) {
        const lat = a * P.W / 2 * 0.86, z = zOf(L - S.tailLean * 0.55);
        const g = merge([tube([[lat, ey, z + 0.2], [lat, ey, z - 0.035]], er, 10, 0xc4c8cc, CHROME), cyl(er * 0.82, 0.004, 0x030303, lat, ey, z - 0.03, RUBBER, 10, Math.PI / 2)]);
        add('bumperR', g);
    }
    if ((P.exhaust || []).length) ctx.exhaustAt = [P.exhaust[0] * P.W / 2 * 0.86, ey, zOf(L) - 0.05];
    // ---------------------------------------------------------------- tow hooks, mud flaps
    if (full && (P.towHook || P.style === 'pickup' || P.style === 'suv')) add('bumperR', merge([box(0.07, 0.07, 0.16, 0x1a1a1c, 0, S.sill + 0.03, zOf(L - 0.1), TRIM), cyl(0.026, 0.05, 0xb8bcc0, 0, S.sill + 0.075, zOf(L - 0.02), CHROME, 8)]));
    if (full && P.mudflaps) for (const s of [1, -1]) for (const ax of [S.fax, S.rax]) shell.geo(box(P.tw * 0.95, P.wr * 0.75, 0.012, 0x08080a, s * P.track / 2, P.wr * 0.62, zOf(ax + S.archR * 0.93), RUBBER, -0.12));
    // ---------------------------------------------------------------- air: intakes, wings, lips, scoops, splitters
    if (P.sideIntake) for (const s of [1, -1]) {
        const x1 = S.rax - S.archR - 0.1, x0 = x1 - (P.intakeLen ?? 0.45), y1 = S.belt(x1) - 0.1, y0 = y1 - (P.intakeH ?? 0.3);
        ctx.sidePatch(shell, s, x0, x1, y0, y1, [0.02, 0.02, 0.022], [0, 0.45, 0.4, code(LAMPK.GRILLE, 2)], { lean: 0.12 });
    }
    // (round 27) the intakes scooped into the side of a car with its own body definition: dark mesh in the hollow
    if (P.body && P.body.pockets) for (const q of P.body.pockets) if (q.dark) for (const s of [1, -1]) {
        const m = (q.e ?? 0.03) * 0.8;
        ctx.sidePatch(shell, s, q.x0 + m, q.x1 - m, q.y0 + m, q.y1 - m, [0.02, 0.02, 0.022], [0, 0.45, 0.4, code(LAMPK.GRILLE, 2)], { lean: q.lean || 0, off: 0.003 });
    }
    const deckY = S.top(L - S.tailLean - 0.1);
    if (P.wing) {
        const h = P.wing === 'low' ? 0.1 : P.wing === 'high' ? 0.28 : 0.2, wz = zOf(L - S.tailLean - 0.12), w = P.W * (P.wingW ?? 0.86);
        const col = P.wingBody ? bodyCol : 0x0c0c0e, mt = P.wingBody ? bodyPaint : GLOSSBLK;
        shell.geo(box(w, 0.028, 0.26, col, 0, deckY + h + 0.02, wz, mt, 0.1));
        shell.geo(box(w, 0.012, 0.05, col, 0, deckY + h + 0.045, wz - 0.13, mt, 0.5));
        for (const s of [1, -1]) {
            shell.geo(box(0.03, h + 0.03, 0.1, col, s * w * 0.34, deckY + h / 2, wz + 0.03, mt, -0.35));
            shell.geo(box(0.012, 0.11, 0.3, col, s * w * 0.5, deckY + h + 0.02, wz, mt));
        }
    }
    if (P.lip) add(P.boot === 'lid' && full ? 'boot' : 'shell', box(S.half(L - 0.2) * 1.7, 0.026, 0.09, bodyCol, 0, deckY + 0.02, zOf(L - S.tailLean - 0.06), bodyPaint, 0.18));
    if (P.ducktail) add(P.boot && full ? 'boot' : 'shell', box(S.half(L - 0.2) * 1.75, 0.05, 0.2, bodyCol, 0, deckY + 0.035, zOf(L - S.tailLean - 0.1), bodyPaint, 0.3));
    if (P.scoop) {
        const sx = cowlX * 0.55, sy = S.top(sx) + 0.02, sl = Math.atan2(S.top(sx - 0.2) - S.top(sx + 0.2), 0.4);
        add('bonnet', box(0.44, 0.05, 0.5, bodyCol, 0, sy - 0.012, zOf(sx), bodyPaint, -sl));
        add('bonnet', box(0.38, 0.03, 0.02, 0x060606, 0, sy - 0.004 + 0.25 * Math.sin(sl), zOf(sx) + 0.25, TRIM));
    }
    // bonnet vents: a pair by default; (round 26) or a model's own list of [place as a share of the bonnet's length, off centre, width, length]
    if (P.vents && full) for (const [f, lat, vw, vl] of Array.isArray(P.vents) ? P.vents : [[0.6, 0.3, 0.2, 0.3], [0.6, -0.3, 0.2, 0.3]]) {
        const vx = cowlX * f, y = S.top(vx);
        add('bonnet', box(vw, 0.004, vl, 0x050506, lat, y + 0.004 + 0.02, zOf(vx), [0, 0.5, 0.3, code(LAMPK.GRILLE, 0)], Math.atan2(S.top(vx - vl / 2) - S.top(vx + vl / 2), -vl)));
    }
    if (P.splitter) add('bumperF', box(P.W * 0.9, 0.018, 0.2, 0x08080a, 0, S.sill + (P.chin ?? 0.02) - 0.012, zOf(0.06), GLOSSBLK));
    if (P.diffuser && full) { const q = []; for (let i = -3; i <= 3; i++) q.push(box(0.012, 0.09, 0.3, 0x08080a, i * P.W * 0.1, S.sill + 0.05, zOf(L - 0.16), GLOSSBLK, -0.25)); add('bumperR', merge(q)); }
    if (P.skirts) for (const s of [1, -1]) { const xm = (S.fax + S.rax) / 2; shell.geo(box(0.03, 0.05, S.rax - S.fax - S.archR * 2 - 0.05, 0x08080a, s * (S.half(xm) + 0.004), S.sill + 0.015, zOf(xm), GLOSSBLK)); }
    if (P.rails && !lod) for (const s of [1, -1]) {
        const x0 = roofX0 + 0.15, x1 = Math.max(x0 + 0.5, roofX1 - 0.1), lat = ctx.latAt((x0 + x1) / 2, P.H - P.crown - 0.03) - 0.02;
        if (lat > 0.2) shell.geo(tube([[s * lat, S.top(x0) - P.crown, zOf(x0)], [s * lat, S.top(x0 + 0.1) - P.crown + 0.05, zOf(x0 + 0.1)], [s * lat, S.top(x1 - 0.1) - P.crown + 0.05, zOf(x1 - 0.1)], [s * lat, S.top(x1) - P.crown, zOf(x1)]], 0.014, 5, P.railChrome ? 0xc8ccd0 : 0x141416, P.railChrome ? CHROME : TRIM));
    }
    // ---------------------------------------------------------------- bumper bars and guards
    for (const front of [true, false]) {
        const kind = front ? P.bumperBar : P.bumperBarR ?? P.bumperBar;
        if (!kind) continue;
        const col = kind === 'chrome' ? 0xd8dce0 : kind === 'body' ? bodyCol : 0x0c0c0e, mt = kind === 'chrome' ? CHROME : kind === 'body' ? bodyPaint : TRIM;
        const y = front ? S.tipH : S.tailTip, hw = (front ? S.half(0) : S.half(L)) + S.flare + 0.02, h = P.barH ?? 0.11, out = 0.045;
        const g = [];
        // the bar is built straight across; the bucket sweeps it back with the body
        const n = 10;
        for (let i = 0; i < n; i++) {
            const a0 = -hw + (2 * hw) * (i / n), a1 = -hw + (2 * hw) * ((i + 1) / n), xm = (a0 + a1) / 2;
            g.push(box(a1 - a0 + 0.002, h, 0.08, col, xm, y, front ? zOf(0) + out - 0.03 : zOf(L) - out + 0.03, mt));
        }
        for (const s of [1, -1]) g.push(box(0.05, h, 0.26, col, s * (hw - 0.005), y, front ? zOf(0.11) : zOf(L - 0.11), mt));      // the return round the corner
        if (P.overriders) for (const s of [1, -1]) g.push(box(0.05, h * 1.7, 0.06, col, s * hw * 0.42, y + 0.02, front ? zOf(0) + out + 0.012 : zOf(L) - out - 0.012, mt));
        add(front ? 'bumperF' : 'bumperR', merge(g));
    }
    if (P.bullbar) {
        const y0 = S.sill + 0.1, y1 = P.noseH + 0.06, z = zOf(0) + 0.1, w = P.W * 0.3;
        const g = [tube([[-w, y0, z], [-w, y1, z], [w, y1, z], [w, y0, z]], 0.028, 6, 0x101012, TRIM), tube([[-w, (y0 + y1) / 2, z], [w, (y0 + y1) / 2, z]], 0.024, 6, 0x101012, TRIM)];
        add('bumperF', merge(g));
    }
    // ---------------------------------------------------------------- wings that stand apart from the body (old cars, off-roaders)
    if (P.fenders) addFenders(ctx, shell, bodyCol, bodyPaint);
    if (P.boards) for (const s of [1, -1]) {
        const x0 = S.fax + S.archR * 0.7, x1 = S.rax - S.archR * 0.7, lat = P.W / 2 - 0.1;
        shell.geo(box(0.2, 0.03, x1 - x0, P.boards === 'body' ? bodyCol : 0x0c0c0e, s * lat, S.sill + 0.04, zOf((x0 + x1) / 2), P.boards === 'body' ? bodyPaint : TRIM));
    }
    // ---------------------------------------------------------------- police, taxi, emergency
    const roofMid = (roofX0 + roofX1) / 2, roofY = S.top(roofMid);
    if (P.police) {
        shell.geo(box(1.16, 0.035, 0.3, 0x1a1a1c, 0, roofY + 0.025, zOf(roofMid), TRIM));
        for (const s of [1, -1]) shell.geo(box(0.05, 0.06, 0.05, 0x1a1a1c, s * 0.45, roofY, zOf(roofMid), TRIM));
        shell.geo(box(0.54, 0.1, 0.27, 0xff1010, 0.3, roofY + 0.095, zOf(roofMid), [0, 0.12, 0, LAMPK.SIREN_R]));
        shell.geo(box(0.54, 0.1, 0.27, 0x1030ff, -0.3, roofY + 0.095, zOf(roofMid), [0, 0.12, 0, LAMPK.SIREN_B]));
        const pb = [];
        const z = zOf(0) + 0.07, y0 = S.sill + 0.08, y1 = P.noseH + 0.02;
        for (const s of [1, -1]) pb.push(tube([[s * 0.34, y0, z - 0.03], [s * 0.34, y1, z], [s * 0.3, y1 + 0.04, z - 0.03]], 0.025, 6, 0x0c0c0e, TRIM));
        pb.push(tube([[-0.34, y1 - 0.06, z], [0.34, y1 - 0.06, z]], 0.022, 6, 0x0c0c0e, TRIM), tube([[-0.34, (y0 + y1) / 2, z], [0.34, (y0 + y1) / 2, z]], 0.022, 6, 0x0c0c0e, TRIM));
        add('bumperF', merge(pb));
        if (full) {
            // lettering on the doors
            const r = nameRect('POLICE');
            for (const s of [1, -1]) {
                const d = S.doors[0], x = (d.x0 + d.x1) / 2, y = (S.belt(x) + S.sill) / 2 + 0.1, lat = ctx.latAt(x, y) + 0.006, w = 0.62, h = 0.085;
                const z0 = zOf(x) + s * w / 2, z1 = zOf(x) - s * w / 2;
                ctx.bk(ctx.B.doorFL ? 'doorF' + (s > 0 ? 'L' : 'R') : 'shell').rest.quad([s * lat, y - h, z0, r[0], r[1]], [s * lat, y - h, z1, r[2], r[1]], [s * lat, y + h, z1, r[2], r[3]], [s * lat, y + h, z0, r[0], r[3]], [0.05, 0.06, 0.1], [0, 0.4, 0.1, LAMPK.DECAL]);
            }
        }
    }
    if (P.taxi) {
        shell.geo(box(0.6, 0.16, 0.2, 0xfff2b0, 0, roofY + 0.1, zOf(roofMid), [0, 0.4, 0, LAMPK.GLOW]));
        shell.geo(box(0.66, 0.03, 0.26, 0x101012, 0, roofY + 0.015, zOf(roofMid), TRIM));
        if (full) for (const s of [1, -1]) for (let i = 0; i < 10; i++) {
            const x = S.doors[0].x0 + 0.1 + i * 0.22, y = S.belt(x) - 0.17;
            if ((i & 1) === 0) shell.geo(box(0.005, 0.08, 0.11, 0x101010, s * (ctx.latAt(x, y) + 0.005), y, zOf(x), TRIM));
        }
    }
    if (P.spare) {
        const z = zOf(L - S.tailLean * 0.5) - 0.13, y = Math.max(0.9, S.tailTip + 0.42), r = Math.min(0.4, P.wr * 0.95);
        const sp = [cyl(r, P.tw * 0.9, 0x101012, P.spareX ?? 0, y, z, RUBBER, full ? 20 : 8, Math.PI / 2)];
        if (full) sp.push(cyl(r * 0.62, P.tw * 0.9 + 0.01, P.spareCover ? bodyCol : 0x8a8d92, P.spareX ?? 0, y, z - 0.004, P.spareCover ? bodyPaint : STEEL, 14, Math.PI / 2));
        add('boot', merge(sp));
    }
    // ---------------------------------------------------------------- the bodies of trucks
    const cabRoofX = (roofX0 + Math.min(roofX1, roofX0 + 1.2)) / 2, cabRoofY = S.top(cabRoofX);
    if (P.box) {
        const b = P.box, zc = zOf((b.x0 + b.x1) / 2), len = b.x1 - b.x0, BM = [0, 0.5, 0.05, 0];
        shell.geo(box(b.w, b.y1 - b.y0, len, b.col ?? 0xf4f4f0, 0, (b.y0 + b.y1) / 2, zc, BM));
        if (full && !b.plain) {
            // corner posts, a roll-up door at the back with its ribs, a frame rail below
            for (const s of [1, -1]) for (const e of [b.x0, b.x1]) shell.geo(box(0.05, b.y1 - b.y0, 0.05, 0xb8bcc0, s * (b.w / 2), (b.y0 + b.y1) / 2, zOf(e) + (e === b.x0 ? -0.02 : 0.02), STEEL));
            for (let i = 1; i < 8; i++) shell.geo(box(b.w * 0.9, 0.012, 0.012, 0x9a9da2, 0, b.y0 + (b.y1 - b.y0) * (i / 8), zOf(b.x1) - 0.004, STEEL));
            shell.geo(box(b.w + 0.03, 0.05, len + 0.03, 0x8a8d92, 0, b.y1, zc, STEEL));
        }
        if (b.stripe) for (const s of [1, -1]) shell.geo(box(0.01, 0.28, len * 0.96, b.stripe, s * (b.w / 2 + 0.004), b.y0 + (b.y1 - b.y0) * 0.42, zc, [0, 0.4, 0.1, 0]));
        if (b.chrome) for (const s of [1, -1]) shell.geo(box(0.012, (b.y1 - b.y0) * 0.5, len * 0.5, 0xc8ccd0, s * (b.w / 2 + 0.004), b.y0 + (b.y1 - b.y0) * 0.3, zc + len * 0.15, CHROME));
        if (b.ladder && !lod) {
            for (const s of [1, -1]) shell.geo(box(0.05, 0.08, len * 0.92, 0xc8ccd0, s * 0.3, b.y1 + 0.16, zc, CHROME));
            for (let i = 0; i < 12; i++) shell.geo(box(0.6, 0.03, 0.04, 0xc8ccd0, 0, b.y1 + 0.16, zc - len * 0.44 + i * len * 0.08, CHROME));
        }
        // a water cannon on the roof (the fire engine's: game/jobs.js sprays from it)
        if (b.cannon && !lod) {
            shell.geo(cyl(0.17, 0.28, 0xc8ccd0, 0, b.y1 + 0.14, zOf(b.x0) - 0.55, CHROME, 10));
            shell.geo(cyl(0.075, 0.95, 0xb01414, 0, b.y1 + 0.4, zOf(b.x0) - 0.2, [0, 0.4, 0.3, 0], 8, Math.PI / 2 - 0.22));
        }
        if (b.hopper) shell.geo(box(b.w * 0.96, (b.y1 - b.y0) * 0.75, 1.0, 0x30343a, 0, b.y0 + (b.y1 - b.y0) * 0.4, zOf(b.x1) - 0.3, [0, 0.5, 0.6, 0], 0.35));
        if (b.tank) shell.geo(cyl((b.y1 - b.y0) / 2, len, b.col ?? 0xc8ccd0, 0, (b.y0 + b.y1) / 2, zc, b.tank === 'steel' ? STEEL : BM, 18, Math.PI / 2));
        if (!lod) {
            shell.geo(box(b.w + 0.02, 0.06, len + 0.02, 0x9a9da2, 0, b.y0, zc, STEEL));
            shell.geo(box(b.w * 0.92, 0.1, 0.06, 0x101012, 0, Math.max(0.45, b.y0 - 0.45), zOf(b.x1) - 0.02, TRIM));
            // tail lamps on the frame under the body
            for (const s of [1, -1]) {
                shell.geo(box(0.16, 0.09, 0.03, 0xa00a06, s * (b.w / 2 - 0.2), Math.max(0.5, b.y0 - 0.3), zOf(b.x1) - 0.03, [0, 0.1, 0.3, LAMPK.TAIL]));
                shell.geo(box(0.09, 0.09, 0.03, 0xff7010, s * (b.w / 2 - 0.36), Math.max(0.5, b.y0 - 0.3), zOf(b.x1) - 0.03, [0, 0.1, 0.3, s > 0 ? LAMPK.IND_L : LAMPK.IND_R]));
            }
        }
    }
    if (P.flat) {
        const b = P.flat, zc = zOf((b.x0 + b.x1) / 2), len = b.x1 - b.x0;
        shell.geo(box(b.w, 0.1, len, 0x2a2c30, 0, b.y, zc, [0, 0.5, 0.6, 0], b.tilt || 0.02));
        shell.geo(box(b.w, 0.9, 0.08, 0x2a2c30, 0, b.y + 0.45, zOf(b.x0) - 0.04, [0, 0.5, 0.6, 0]));
        if (!lod) for (const s of [1, -1]) shell.geo(box(0.05, 0.12, len, 0xc8a020, s * (b.w / 2 - 0.02), b.y + 0.08, zc, [0, 0.5, 0.2, 0]));
        if (!lod) for (const s of [1, -1]) shell.geo(box(0.16, 0.09, 0.03, 0xa00a06, s * (b.w / 2 - 0.2), b.y - 0.2, zOf(b.x1) - 0.02, [0, 0.1, 0.3, LAMPK.TAIL]));
    }
    if (P.boom) {
        // a wrecker's boom: an A-frame behind the cab, an arm leaning back over the tail, the winch and the cable
        const b = P.boom, zm = zOf(b.x), yb = P.flat ? P.flat.y + 0.05 : 1.1, M = [0, 0.45, 0.5, 0], col = 0x2a2c30;
        for (const s of [1, -1]) shell.geo(box(0.12, b.h, 0.14, col, s * 0.45, yb + b.h / 2, zm, M));
        shell.geo(box(1.02, 0.12, 0.16, col, 0, yb + b.h, zm, M));
        const ay = yb + b.h * 0.5, by = yb + b.h + 0.3, zt = zOf(L) - 0.1, dy = by - ay, dz = zt - zm, len = Math.hypot(dy, dz);
        shell.geo(box(0.2, 0.2, len, 0xf2c21a, 0, (ay + by) / 2, (zm + zt) / 2, M, Math.atan2(dy, -dz)));
        if (!lod) {
            shell.geo(cyl(0.2, 0.7, 0x8a8d92, 0, yb + 0.22, zm - 0.45, STEEL, 10, 0, 0, Math.PI / 2));
            shell.geo(box(0.03, by - 0.75, 0.03, 0x101012, 0, (by + 0.75) / 2, zt, TRIM));
            shell.geo(box(0.9, 0.1, 0.16, col, 0, 0.62, zt + 0.05, M));
        }
    }
    if (P.tipper) {
        // a tipping body: a tub with a cab shield
        const b = P.tipper, zc = zOf((b.x0 + b.x1) / 2), len = b.x1 - b.x0, M = [0, 0.55, 0.5, 0], h = b.y1 - b.y0;
        shell.geo(box(b.w, 0.08, len, b.col, 0, b.y0, zc, M));
        for (const s of [1, -1]) shell.geo(box(0.07, h, len, b.col, s * (b.w / 2 - 0.035), b.y0 + h / 2, zc, M));
        shell.geo(box(b.w, h, 0.07, b.col, 0, b.y0 + h / 2, zOf(b.x1) + 0.035, M, 0.25));
        shell.geo(box(b.w, h * 1.1, 0.07, b.col, 0, b.y0 + h * 0.55, zOf(b.x0) - 0.035, M));
        shell.geo(box(b.w, 0.07, 1.3, b.col, 0, b.y1 + h * 0.1, zOf(b.x0 - 0.6), M));
        if (!lod) for (let i = 1; i < 6; i++) for (const s of [1, -1]) shell.geo(box(0.05, h * 0.9, 0.08, b.col, s * (b.w / 2 + 0.01), b.y0 + h / 2, zOf(b.x0 + len * i / 6), M));
        shell.geo(box(b.w * 0.5, 0.3, len * 0.8, 0x1a1a1c, 0, b.y0 - 0.2, zc, TRIM));
    }
    if (P.drum) {
        // a mixer: a drum on a slope, a hopper and a chute behind
        const b = P.drum, len = b.x1 - b.x0, zc = zOf((b.x0 + b.x1) / 2), M = [0, 0.45, 0.4, 0], tilt = Math.PI / 2 - 0.2;
        shell.geo(cyl(b.r, len * 0.62, b.col, 0, b.y, zc + len * 0.06, M, lod ? 10 : 18, tilt));
        shell.geo(cyl(b.r, len * 0.26, b.col, 0, b.y - 0.1, zc + len * 0.47, M, lod ? 10 : 18, tilt, 0, 0, b.r * 0.55));
        shell.geo(cyl(b.r * 0.5, len * 0.3, b.col, 0, b.y + 0.22, zc - len * 0.38, M, lod ? 8 : 14, tilt + Math.PI, 0, 0, b.r));
        if (!lod) for (const k of [-0.1, 0.12]) shell.geo(cyl(b.r + 0.012, 0.16, b.stripe ?? 0xd03a1a, 0, b.y - k * 0.4, zc + len * k, M, 18, tilt));
        shell.geo(box(1.0, 0.5, 0.7, 0x9a9da2, 0, b.y + 0.75, zOf(b.x1) + 0.5, STEEL, 0.3));
        shell.geo(box(0.45, 0.1, 1.3, 0x9a9da2, 0, b.y - 0.55, zOf(b.x1) - 0.2, STEEL, 0.6));
        shell.geo(box(2.2, 0.2, len, 0x1a1a1c, 0, 1.15, zc, TRIM));
    }
    if (P.deck2 && !lod) {
        // a double-decker: the lower deck's windows and a band between the decks
        const y0 = 1.3, y1 = P.deck2 - 0.45;
        for (const s of [1, -1]) {
            let x = cowlX + 0.9;
            while (x < L - 1.2) { ctx.sidePatch(shell, s, x, x + (P.windows || 1.1) - 0.1, y0, y1, [0.03, 0.04, 0.05], [0, 0.06, 0.9, LAMPK.GLASS], { off: 0.016 }); x += P.windows || 1.1; }
            ctx.sidePatch(shell, s, 0.3, L - 0.3, P.deck2 - 0.3, P.deck2 - 0.06, [0.93, 0.9, 0.8], [0, 0.4, 0.1, 0], { off: 0.016 });
        }
        // the open platform at the back
        shell.geo(box(0.9, 1.9, 0.02, 0x0a0a0c, -P.W / 2 + 0.5, 1.3, zOf(L) + 0.012, TRIM));
    }
    if (CITY_STRIPES && P.police && !lod) for (const s of [1, -1]) { ctx.sidePatch(shell, s, 0.45, L - 0.3, S.belt(L / 2) - 0.34, S.belt(L / 2) - 0.17, CITY_STRIPES[0], [0, 0.4, 0.1, 0], { off: 0.007 }); ctx.sidePatch(shell, s, 0.45, L - 0.3, S.belt(L / 2) - 0.43, S.belt(L / 2) - 0.36, CITY_STRIPES[1], [0, 0.4, 0.1, 0], { off: 0.007 }); }
    if (P.sideStripe !== undefined && !lod) for (const s of [1, -1]) ctx.sidePatch(shell, s, 0.5, L - 0.3, S.belt(L / 2) - 0.34, S.belt(L / 2) - 0.14, hexCol(P.sideStripe), [0, 0.4, 0.1, 0], { off: 0.007 });
    if (P.blackBand && !lod) for (const s of [1, -1]) for (const y of [S.belt(L / 2) - 0.12, S.belt(L / 2) - 0.6, S.sill + 0.3]) ctx.sidePatch(shell, s, cowlX + 0.2, L - 0.2, y, y + 0.07, [0.03, 0.03, 0.035], [0, 0.5, 0.1, 0], { off: 0.007 });
    if (P.sideExhaust && !lod) for (const s of [1, -1]) {
        const x0 = S.fax + S.archR + 0.25, x1 = S.rax - S.archR - 0.1, lat = P.W / 2 - 0.03;
        shell.geo(tube([[s * (lat - 0.12), S.sill + 0.02, zOf(x0)], [s * lat, S.sill, zOf(x0 + 0.2)], [s * lat, S.sill, zOf(x1)]], 0.04, 8, 0xc4c8cc, CHROME, true));
    }
    if (P.stackOne) {
        const x = cowlX - 0.5, lat = (P.bodyW ? P.bodyW / 2 : 0.4) * 0.6;
        shell.geo(tube([[lat, S.top(x) - 0.05, zOf(x)], [lat, S.top(x) + 0.75, zOf(x)], [lat, S.top(x) + 0.85, zOf(x + 0.08)]], 0.035, 8, 0x1a1a1c, [0, 0.5, 0.7, 0]));
    }
    if (P.rollbar) {
        const x = (P.seatX || L * 0.7) + 0.35, w = (P.bodyW || 0.8) / 2 + 0.25, y1 = P.H;
        shell.geo(tube([[w, S.sill + 0.5, zOf(x)], [w, y1, zOf(x)], [-w, y1, zOf(x)], [-w, S.sill + 0.5, zOf(x)]], 0.03, 6, 0x1a1a1c, TRIM));
    }
    if (P.siren) {
        shell.geo(box(1.5, 0.12, 0.26, 0xff1010, 0, cabRoofY + 0.08, zOf(cabRoofX), [0, 0.2, 0, LAMPK.SIREN_R]));
        shell.geo(box(0.4, 0.13, 0.27, 0xf4f4f4, 0, cabRoofY + 0.08, zOf(cabRoofX), [0, 0.2, 0, LAMPK.SIREN_B]));
    }
    if (P.amber) shell.geo(box(0.9, 0.1, 0.2, 0xffa018, 0, cabRoofY + 0.07, zOf(cabRoofX), [0, 0.3, 0, LAMPK.GLOW]));
    if (P.stacks) for (const s of [1, -1]) shell.geo(cyl(0.07, 1.9, 0xc8ccd0, s * (P.W / 2 - 0.16), 2.3, zOf(roofX1 + 0.14), CHROME, 10));
    if (P.fifth) shell.geo(cyl(0.5, 0.08, 0x1a1a1c, 0, P.deckH + 0.06, zOf(S.rax - 0.3), [0, 0.5, 0.6, 0], 14));
    if (P.fins) for (const s of [1, -1]) {
        // tail fins: blades that rise along the top of the rear wings to a point at the tail
        const x0 = rwX - 0.3, x1 = L - S.tailLean - 0.01, n = 8, col = hexCol(bodyCol);
        const base = (x) => { const y = S.top(x) - 0.05, lat = ctx.latAt(x, y); return [lat > 0 ? lat : S.half(x), y]; };
        for (let i = 0; i < n; i++) {
            const xa = x0 + (x1 - x0) * (i / n), xb = x0 + (x1 - x0) * ((i + 1) / n);
            const ha = P.fins * Math.pow(i / n, 1.5), hb = P.fins * Math.pow((i + 1) / n, 1.5);
            const [la, ya] = base(xa), [lb, yb] = base(xb);
            const A = [s * la, ya, zOf(xa)], B2 = [s * lb, yb, zOf(xb)], C = [s * (lb - 0.02), yb + 0.05 + hb, zOf(xb)], D = [s * (la - 0.02), ya + 0.05 + ha, zOf(xa)];
            const Ai = [s * (la - 0.09), ya + 0.03, zOf(xa)], Bi = [s * (lb - 0.09), yb + 0.03, zOf(xb)];
            if (s > 0) { shell.quad(A, D, C, B2, col, bodyPaint); shell.quad(Ai, Bi, C, D, col, bodyPaint); } else { shell.quad(A, B2, C, D, col, bodyPaint); shell.quad(Ai, D, C, Bi, col, bodyPaint); }
            if (i === n - 1) { if (s > 0) shell.tri(B2, C, Bi, col, bodyPaint); else shell.tri(B2, Bi, C, col, bodyPaint); }
        }
    }
    if (P.long && !lod) shell.geo(box(0.5, 0.2, 2.2, 0x16161a, 0, P.H + 0.08, zOf(L * 0.7), TRIM));
    if (P.roofBox) shell.geo(box(0.8, 0.3, 1.9, 0x101012, 0, P.H + 0.2, zOf((roofX0 + roofX1) / 2 + 0.1), GLOSSBLK));
    void PLASTIC; void C_LINE;
}

// Wings that stand apart from the body. 'bulb': the rounded pods of an old car, running
// from the lamps back into the doors. 'flat': the flat-topped guards of an off-roader.
function addFenders(ctx, bkt, bodyCol, bodyPaint) {
    const { P, S, full } = ctx, { xMid } = S;
    const kind = P.fenders, fw = P.fenderW ?? 0.2, col = hexCol(P.fenderBlack ? 0x0c0c0e : bodyCol), mt = P.fenderBlack ? TRIM : bodyPaint;
    for (const [ax, frontAxle] of [[S.fax, true], [S.rax, false]]) for (const s of [1, -1]) {
        if ((P.fendersFront && !frontAxle) || (P.fendersRear && frontAxle)) continue;
        const wr = frontAxle ? P.wrF ?? P.wr : P.wr, R0 = wr + (S.archR - P.wr);
        const latO = P.W / 2, latI = latO - fw - 0.02;
        const sec = [];
        if (kind === 'flat') {
            // a flat top with sloping ends
            const top = R0 + 0.035, e = R0 + 0.16;
            for (const [dx, y] of [[-e, 0.02], [-R0 * 0.72, top], [R0 * 0.72, top], [e, 0.02]]) sec.push({ x: ax + dx, yo: wr + y, yi: wr + y, w: 1, lip: 0.04 });
        } else {
            // a pod: highest just ahead of (or behind) the axle, long tail towards the doors
            const n = full ? 14 : 6, lenF = P.fenderLenF ?? R0 + 0.3, lenB = P.fenderLenB ?? R0 + 0.55;
            const fwd = frontAxle ? lenF : lenB, back = frontAxle ? lenB : lenF;
            for (let i = 0; i <= n; i++) {
                const t = i / n, a = Math.PI * t;
                const dx = -Math.cos(a) * (t < 0.5 ? fwd : back);
                const h = Math.pow(Math.sin(a), 0.62);
                sec.push({ x: ax + dx, yo: wr + (R0 + 0.03) * h * 0.92 + 0.01, yi: wr + (R0 + (P.fenderH ?? 0.1)) * h + 0.01, w: Math.pow(Math.sin(a), 0.45), lip: 0.02 });
            }
        }
        // each section: from inside the body side, over the crown and the outer shoulder, down
        // to the lip over the tyre. The inner edge is found on the body itself (so the wing
        // grows out of it instead of floating beside it), and where a pod narrows to nothing
        // at its ends it closes into the body.
        const body = (x, y) => {
            let l = ctx.latAt(x, y);
            for (let k = 1; l < 0 && k < 8; k++) l = ctx.latAt(x, y - k * 0.05);
            return l < 0 ? latI : Math.min(l, latO - 0.03);
        };
        // the section: a quarter ellipse from the body over the crown to the outer side, then
        // the lip down to the arch, then back under the wing to the body
        const NA = kind === 'flat' ? 2 : full ? 5 : 3, NJ = NA + 2;
        const pt = (c, j) => {
            const zz = xMid - c.x;
            const lb = body(c.x, c.yi) - 0.012;
            const lo = lb + (latO - lb) * c.w;
            const dxa = Math.abs(c.x - ax), ya = dxa < R0 ? wr + Math.sqrt(R0 * R0 - dxa * dxa) : S.sill + 0.02;
            const yl = Math.min(c.yo - 0.02, Math.max(ya, S.sill + 0.02));
            const ym = Math.max(yl, c.yo - (c.yo - yl) * 0.3);
            if (j <= NA) {
                const t = j / NA * Math.PI / 2, top = kind === 'flat' ? c.yi : c.yi + 0.004 * c.w;
                return [s * (lb + (lo - 0.006 * c.w - lb) * Math.sin(t)), ym + (top - ym) * Math.cos(t), zz];
            }
            if (j === NA + 1) return [s * (lo - 0.004), yl, zz];
            return [s * lb, Math.min(yl + 0.01, c.yi - 0.03), zz];     // under the wing, back to the body
        };
        for (let i = 0; i < sec.length - 1; i++) for (let j = 0; j < NJ; j++) {
            const a = pt(sec[i], j), b = pt(sec[i + 1], j), c = pt(sec[i + 1], j + 1), d = pt(sec[i], j + 1);
            if (s > 0) bkt.quad(a, b, c, d, col, mt); else bkt.quad(a, d, c, b, col, mt);
        }
    }
}
