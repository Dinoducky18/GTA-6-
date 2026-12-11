// Round 20, second pass: detail that reads at play distance (3-15 m), added to the full
// (near) body after everything the shading bake knows about, so the baked shading still fits
// (it goes in each panel's "tail": carbody.js geoOf, carao.js applyAo). Everything here is
// part of a mesh the car already has (no draw calls), follows the soft-body cage and dents,
// and is left out in the Mini edition.
//
//   addDetail(ctx)       while a full body is grown (carbody.js build): layered lamp clusters
//                        (an LED strip and an inner bezel in each headlamp, a light bar and a
//                        divider in each tail lamp), a third brake light, a recess and lamps
//                        round the rear plate, mirror arms, a diffuser strip
//   finishBody(m)        after the baked shading is applied (carbody.js buildBody): the lower
//                        bumpers that curl under the car are lit as the faces they are seen as
//                        (their normals turned towards the end of the car) and not shaded as
//                        deep as the floor

import { Bucket, LAMPK, code, TRIM, CHROME, GLOSSBLK, C_DARK } from './carkit.js';
import { aoFactor } from './carao.js';
import { tube } from './carkit.js';

const tailOf = (ctx, panel) => {
    const b = ctx.bk(ctx.full && ctx.B[panel] ? panel : 'shell');
    return b.tail || (b.tail = new Bucket(ctx.warp));
};

export function addDetail(ctx) {
    const { P, S } = ctx;
    if (!ctx.facePatch || !ctx.faceAt) return;
    const patch = ctx.facePatch, list = { true: P.F || [], false: P.R || [] };
    const spanOf = ctx.faceSpan || { true: [S.sill + (P.chin ?? 0.02), P.noseH], false: [S.sill + (P.diff ?? 0.07), S.knee] };
    const LED = [0, 0.05, 0.5, code(LAMPK.DRL, 2)];
    for (const front of [true, false]) {
        const [lo, hi] = spanOf[front];
        const topLayer = P.body ? 2 : list[front].length + 1;      // (round 28: close over the lamp on a reworked body; further out it folded)
        ctx.faceLayer(topLayer);
        const bumpTop = front ? S.bumpTopF : S.bumpTopR;
        for (const [type, a0, a1, r0, r1, o = {}] of list[front]) {
            if (a1 <= a0) continue;
            const y0 = o.h ? r0 * P.H : lo + r0 * (hi - lo), y1 = o.h ? r1 * P.H : lo + r1 * (hi - lo), h = y1 - y0, mid = (y0 + y1) / 2;
            const panel = mid < bumpTop ? (front ? 'bumperF' : 'bumperR') : (!front && (P.boot === 'tailgate' || ((P.boot === 'hatch' || P.boot === 'lid') && a1 < 0.5 && !/tail|rind|brake/.test(type)))) ? 'boot' : 'shell';
            const t = tailOf(ctx, panel);
            const sides = o.c ? [0] : o.one ? [o.one] : [1, -1];
            if (type === 'head' && !o.r && !o.dome && h > 0.04) {
                // a daytime-running LED strip along the lower edge of the headlamp, and a chrome inner bezel above it
                for (const s of sides) {
                    // (the lamp's own shape: its rise, lean and taper, so the strip stays inside its outline)
                    const shp = { up: o.up || 0, sx: o.sx, taper: o.taper, tin: o.tin, round: 0.5 };
                    const r = patch(front, t, 'drl', a0 + (a1 - a0) * 0.1, a1 - (a1 - a0) * 0.1, y0 + h * 0.16, y0 + h * 0.28, shp, s, { mat: LED, lift: 0.006 });
                    ctx.lampRanges.push({ panel, start: r.start, count: r.count, kind: LAMPK.DRL, pos: ctx.W3(r.pos), front, tail: true });
                    patch(front, t, 'chrome', a0 + (a1 - a0) * 0.08, a1 - (a1 - a0) * 0.08, y0 + h * 0.32, y0 + h * 0.36, { up: o.up || 0, sx: o.sx, taper: o.taper, tin: o.tin }, s, { lift: 0.005 });
                }
            }
            if (type === 'tail' && h > 0.05) {
                // a light bar across the top of the tail lamp and a dark divider below it (two layers inside the lens)
                for (const s of sides) {
                    const r = patch(front, t, 'tail', a0 + (a1 - a0) * 0.05, a1 - (a1 - a0) * 0.05, y1 - h * 0.24, y1 - h * 0.12, { up: (o.up || 0), round: 0.5 }, s, { mat: [0, 0.05, 0.4, code(LAMPK.TAIL, 2)], col: 0xff2010, lift: 0.006 });
                    ctx.lampRanges.push({ panel, start: r.start, count: r.count, kind: LAMPK.TAIL, pos: ctx.W3(r.pos), front, tail: true });
                    patch(front, t, 'gloss', a0 + (a1 - a0) * 0.05, a1 - (a1 - a0) * 0.05, y1 - h * 0.5, y1 - h * 0.45, { up: (o.up || 0) * 0.7 }, s, { lift: 0.005 });
                }
            }
            if (type === 'black' && !front && o.c && h > 0.05 && a1 > 0.4) {
                // the dark valance becomes a diffuser: upright fins over its middle, a gloss strip along its top
                patch(false, t, 'grille', 0, a1 * 0.62, y0 + h * 0.08, y0 + h * 0.86, {}, 0, { mat: [0, 0.55, 0.2, code(LAMPK.GRILLE, 1)], col: 0x141416, lift: 0.004 });
                patch(false, t, 'gloss', 0, a1 * 0.98, y1 - h * 0.08, y1 + h * 0.04, {}, 0, { lift: 0.004 });
            }
            if (type === 'plate' && !front) {
                // a recess round the plate (a dark frame a little behind it) and two plate lamps over it
                const hw = (o.c ? a1 * 2 : a1 - a0), ph = hw * (S.half(S.L) + S.flare) / 4 / 2, pm = mid;
                ctx.faceLayer(0);      // (under the plate, which lies on its own layer)
                patch(false, t, 'gloss', o.c ? 0 : a0 - 0.03, o.c ? a1 * 1.12 : a1 + 0.03, pm - ph - 0.02, pm + ph + 0.025, {}, o.c ? 0 : (o.one || 1), { lift: -0.0015 });
                ctx.faceLayer(topLayer);
                for (const sx of [-1, 1]) {
                    const cx = o.c ? sx * a1 * 0.55 : (a0 + a1) / 2 + sx * hw * 0.3;
                    const r = patch(false, t, 'glow', Math.abs(cx) - 0.025, Math.abs(cx) + 0.025, pm + ph + 0.006, pm + ph + 0.02, {}, Math.sign(cx) || 1, { col: 0xf4f0e0, mat: [0, 0.3, 0, code(LAMPK.SIDE)], lift: 0.004 });
                    void r;
                }
            }
        }
    }
    // a third brake light: a red strip in a dark housing at the top of the rear window (cars with one and none of their own)
    const hasBrake = list.false.some((e) => e[0] === 'brake');
    if (!hasBrake && !P.open && !P.bed && P.rearGlass !== false && !P.panel && S.rwX > S.roofX1 + 0.1 && P.style !== 'bus' && P.style !== 'truck') {
        const x = S.roofX1 + 0.06, y = S.top(x) - 0.012, t = tailOf(ctx, P.boot === 'hatch' ? 'boot' : 'shell');
        const z = S.xMid - x, w = 0.17;
        const g = [];
        const sl = (S.top(x + 0.05) - S.top(x - 0.05)) / 0.1, ang = Math.atan(-sl);
        // housing, then the lens just behind and below its front edge
        t.quad([-w, y + 0.012, z - 0.004, 0, 0], [w, y + 0.012, z - 0.004, 1, 0], [w, y - 0.028, z - 0.05, 1, 1], [-w, y - 0.028, z - 0.05, 0, 1], [0.03, 0.03, 0.035], GLOSSBLK);
        const ls = t.count;
        t.quad([-w * 0.9, y + 0.006, z - 0.012, 0, 0], [w * 0.9, y + 0.006, z - 0.012, 1, 0], [w * 0.9, y - 0.016, z - 0.044, 1, 1], [-w * 0.9, y - 0.016, z - 0.044, 0, 1], [0.62, 0.03, 0.02], [0, 0.05, 0.4, code(LAMPK.BRAKE, 3)]);
        ctx.lampRanges.push({ panel: P.boot === 'hatch' && ctx.B.boot ? 'boot' : 'shell', start: ls, count: t.count - ls, kind: LAMPK.BRAKE, pos: ctx.W3([0, y, z]), front: false, tail: true });
        void g; void ang;
    }
    // mirror arms: a slim arm from the door to the housing's inner end, under it (the housings sit on a stub otherwise)
    for (const s of [1, -1]) {
        const name = 'mirror' + (s > 0 ? 'L' : 'R'), at = ctx.extras[name];
        if (!at || P.mirrors === false || P.style === 'van' || P.style === 'bus' || P.style === 'truck' || P.mirrors === 'big') continue;
        const t = tailOf(ctx, name), mx = Math.max(S.cowlX + 0.12, S.dloF + 0.03), lat = ctx.latAt(mx, S.belt(mx) - 0.02);
        if (!(lat > 0)) continue;
        const z = S.xMid - mx;
        t.geo(tube([[s * (lat - 0.005), S.belt(mx) + 0.005, z + 0.03], [s * (lat + 0.05), S.belt(mx) + 0.045, z + 0.035], [s * (lat + 0.09), at[1] - 0.02, z + 0.03]], 0.011, 6, 0x0b0b0d, TRIM));
    }
    void CHROME; void C_DARK;
}

// The lower bumpers: lit as end faces, shaded no deeper than a sheltered panel
export function finishBody(m) {
    if (globalThis.__NH_BAKING) return;      // (the shading bake, web/tools/bake_ao.mjs, sees the body as grown)
    const S = m.shape;
    if (!S || !m.parts) return;
    for (const [name, front] of [['bumperF', true], ['bumperR', false]]) {
        const p = m.parts[name], g = p && p.geometry;
        if (!g) continue;
        const pos = g.attributes.position.array, nor = g.attributes.normal.array, col = g.attributes.color.array, mt = g.attributes.aMat.array;
        const top = (front ? S.tipH : S.tailTip) + 0.06, nz = front ? 1 : -1, n = g.attributes.position.count;
        let ao = g.userData.ao;
        if (ao) { ao = Uint8Array.from(ao); g.userData.ao = ao; }
        for (let i = 0; i < n; i++) {
            const y = pos[i * 3 + 1];
            if (y > top || mt[i * 4] < 0.5) continue;
            if (ao && i < ao.length && ao[i] < 150) {
                const k = aoFactor(150) / aoFactor(ao[i]);
                col[i * 3] *= k; col[i * 3 + 1] *= k; col[i * 3 + 2] *= k; ao[i] = 150;
            }
            if (nor[i * 3 + 1] > -0.08) continue;
            // (the downward lean taken out, the way the face looks kept: a side corner still faces the side. Turning
            // these towards the end of the car made the side corners face away from a viewer beside the car and
            // mirror the bright horizon, so they read silver against the paint)
            const w = 0.7 * Math.min(1, (top - y) / 0.12);
            let x2 = nor[i * 3], y2 = nor[i * 3 + 1] * (1 - w), z2 = nor[i * 3 + 2];
            const hz = Math.hypot(x2, z2);
            if (hz < 0.2) z2 += nz * (0.2 - hz);       // facing almost straight down: lean it towards the end
            const l = Math.hypot(x2, y2, z2) || 1;
            nor[i * 3] = x2 / l; nor[i * 3 + 1] = y2 / l; nor[i * 3 + 2] = z2 / l;
        }
        g.attributes.normal.needsUpdate = true; g.attributes.color.needsUpdate = true;
    }
}
