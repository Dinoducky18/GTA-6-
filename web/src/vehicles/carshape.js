// The shape of a car body, as functions of the distance x from its nose (0 at the
// foremost point, L at the rearmost): the roof line and the underside in side view, the
// width in plan, the belt and waist lines, and the cross-section (a ring of NK points a
// side) at any x. carbody.js lofts a grid through these rings and cuts it into panels.
//
// Three things make the result a car and not an extruded profile:
//
//   the ends close      the upper and lower lines meet at the bumper's foremost point, so
//                       the face is part of the surface, leaning and rounded, not a flat cap
//   the plan is bent    the finished body is swept back towards its corners (bend), as a
//                       bumper is, so bonnet edge, lamps and grille curve with it
//   the section has     a sill that tucks under, a body side that is widest at the waist,
//   features            an edge where the side turns into bonnet or belt, glass that leans
//                       in to a roof rail, a crowned roof, arches with rolled lips and flares
//
// Ring points, bottom centre to top centre (the K numbers name the lines the panels are cut on):

export const NK = 22;
export const K = { FLOOR: 1, SILL: 2, ROCKER: 4, WAIST: 7, EDGE: 10, GLASS: 11, RAIL: 14, ROOF: 15, TOP: 21 };

const rad = (d) => d * Math.PI / 180;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

// A line through points [x, y, r] with each inner corner rounded over a length r of both
// legs; returns y(x). x never runs backwards (an upright face leans by a hair).
export function curve(pts) {
    const xs = [], ys = [];
    const n = pts.length;
    const put = (x, y) => { xs.push(x); ys.push(y); };
    for (let i = 0; i < n; i++) {
        const p = pts[i], r = p[2] || 0;
        if (i === 0 || i === n - 1 || r <= 0) { put(p[0], p[1]); continue; }
        const a = pts[i - 1], b = pts[i + 1];
        const la = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1e-6, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1e-6;
        const ra = Math.min(r, la * 0.5) / la, rb = Math.min(r, lb * 0.5) / lb;
        const ax = p[0] + (a[0] - p[0]) * ra, ay = p[1] + (a[1] - p[1]) * ra, bx = p[0] + (b[0] - p[0]) * rb, by = p[1] + (b[1] - p[1]) * rb;
        for (let j = 0; j <= 8; j++) { const t = j / 8, u = 1 - t; put(u * u * ax + 2 * u * t * p[0] + t * t * bx, u * u * ay + 2 * u * t * p[1] + t * t * by); }
    }
    for (let i = 1; i < xs.length; i++) if (xs[i] < xs[i - 1] + 1e-4) xs[i] = xs[i - 1] + 1e-4;
    const m = xs.length;
    const f = (x) => {
        if (x <= xs[0]) return ys[0];
        if (x >= xs[m - 1]) return ys[m - 1];
        let lo = 0, hi = m - 1;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
        return ys[lo] + (ys[hi] - ys[lo]) * (x - xs[lo]) / (xs[hi] - xs[lo]);
    };
    f.xs = xs; f.ys = ys;
    return f;
}

// (round 27) a smooth line through points [x, y] (monotone cubic: no overshoot between the points); returns y(x)
export function smooth(pts) {
    const n = pts.length, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    if (n === 1) return () => ys[0];
    const d = [], m = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
        if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
        const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
        if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    return (x) => {
        if (x <= xs[0]) return ys[0];
        if (x >= xs[n - 1]) return ys[n - 1];
        let i = 0;
        while (i < n - 2 && x > xs[i + 1]) i++;
        const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    };
}

export function carShape(P) {
    // wings that stand apart from the body leave it narrower, and without arches of its own
    const noArch = !!(P.noArch || P.fenders);
    const L = P.L, H = P.H, hwMax = P.bodyW ? P.bodyW / 2 : P.fenders ? P.W / 2 - (P.fenderW ?? 0.2) : P.W / 2;
    const sill = P.clr + 0.04;
    const fax = P.fo, rax = P.fo + P.wb;
    const archR = P.wr + (P.archGap ?? 0.045);
    const flare = noArch ? 0 : P.flare ?? 0.02;
    // ------------------------------------------------------------ side view: the upper line
    const cowlX = P.cowl, cowlH = P.cowlH;
    const tipH = P.tipH ?? Math.min(sill + 0.3, P.noseH - 0.12);
    const lean = Math.max(0.012, P.lean ?? 0.12);
    const roofX0 = cowlX + (H - cowlH) / Math.tan(rad(P.ws));
    const roofX1 = Math.max(P.roofEnd, roofX0 + 0.1);
    const roofY1 = H - P.roofDrop;
    const tailLean = Math.max(0.012, P.tailLean ?? 0.07);
    const tailTip = P.tailTip ?? Math.min(sill + 0.34, P.tailH - 0.12);
    let rwX = roofX1 + (roofY1 - P.deckH) / Math.tan(rad(P.rw));
    const twoBox = rwX > L - tailLean - 0.3;
    if (twoBox) rwX = Math.min(rwX, L - tailLean - 0.015);
    const knee = twoBox ? P.deckH : P.tailH;
    // the upper line; `lift` raises the roof's corners so that the rounded roof still reaches the car's height
    const upper = (lift) => {
        const up = [[0, tipH, 0], [lean * 0.3, tipH + (P.noseH - tipH) * (P.faceK ?? 0.62), P.faceR ?? 0.05], [lean, P.noseH, P.noseR ?? 0.07]];
        if (cowlX - lean > 0.3) up.push([(lean + cowlX) / 2, (P.noseH + cowlH) / 2 + (P.bonnetBow ?? 0.025) + (P.bonnetBulge || 0), (cowlX - lean) / 2]);
        up.push([cowlX, cowlH, P.cowlR ?? 0.05]);
        const hdr = P.hdrR ?? 0.3, rr = P.roofR ?? 0.4;
        if (roofX1 - roofX0 < 0.7 && hdr > 0.15) {
            // a short roof between two long slopes is one arc, not two corners: an arch from screen to rear window
            const s0 = Math.tan(rad(P.ws)), s1 = (roofY1 - P.deckH) / Math.max(0.05, rwX - roofX1);
            // where the two slopes would meet, raised by lift
            const xa = (roofY1 - H + s0 * roofX0 + s1 * roofX1) / (s0 + s1), ya = H + s0 * (xa - roofX0);
            up.push([xa, ya + lift, Math.max(hdr, rr) + 0.25]);
        } else up.push([roofX0, H + lift, hdr], [roofX1, roofY1 + lift, rr]);
        if (twoBox) up.push([rwX, P.deckH, P.tailR ?? 0.07]);
        else up.push([rwX, P.deckH, P.deckR ?? 0.1], [L - tailLean, P.tailH, P.tailR ?? 0.06]);
        up.push([L - tailLean * 0.3, tailTip + (knee - tailTip) * (P.tailK ?? 0.6), 0.05], [L, tailTip, 0]);
        return curve(up);
    };
    const D = P.body || null;      // (round 27) the car's own body definition (carbodydef.js), if it has one
    let top = D ? curve(D.top) : upper(0);
    for (let it = 0, lift = 0; it < 3 && !D; it++) {
        let mx = 0;
        for (const y of top.ys) if (y > mx) mx = y;
        if (Math.abs(H - mx) < 0.004) break;
        lift += H - mx;
        top = upper(lift);
    }
    // ------------------------------------------------------------ side view: the underside
    const chin = sill + (P.chin ?? 0.02), diff = sill + (P.diff ?? 0.07);
    const chinX = P.chinX ?? Math.max(0.04, lean * 0.5), diffX = P.diffX ?? Math.max(0.04, tailLean * 0.6);
    const bot = D && D.bot ? curve(D.bot) : curve([[0, tipH, 0], [chinX * 0.35, chin + (tipH - chin) * 0.3, 0.04], [chinX, chin, 0.04], [Math.max(chinX + 0.05, fax - archR - 0.05), sill, 0.12],
        [Math.min(L - diffX - 0.05, rax + archR + 0.05), sill, 0.12], [L - diffX, diff, 0.04], [L - diffX * 0.35, diff + (tailTip - diff) * 0.3, 0.04], [L, tailTip, 0]]);
    // ------------------------------------------------------------ plan: the body's half width at the waist
    const nl = P.noseLen ?? Math.max(0.5, P.fo * 0.95), tl = P.tailLen ?? Math.max(0.5, (L - rax) * 0.95);
    const hn = P.haunch || 0, pinch = P.pinch || 0;
    const planF = D && D.plan ? smooth(D.plan) : null;
    const half = planF ? (x) => Math.max(0.2, planF(x) - flare) : (x) => {
        let w = hwMax - flare - hn;
        const a = clamp01(1 - x / nl), b = clamp01(1 - (L - x) / tl);
        w -= P.noseTaper * Math.pow(a, 2.2) + P.tailTaper * Math.pow(b, 2.2);
        if (hn) w += hn * Math.exp(-(((x - rax) / 0.6) ** 2)) + hn * (P.haunchF ?? 0.6) * Math.exp(-(((x - fax) / 0.5) ** 2));
        if (pinch) w -= pinch * Math.exp(-(((x - (fax + rax) / 2) / (P.wb * 0.28)) ** 2));
        return Math.max(0.2, w);
    };
    // the sweep of the plan towards the corners: how far a point at `lat` is moved back at each end
    const fadeF = Math.max(0.12, fax - archR - 0.03), fadeR = Math.max(0.12, L - rax - archR - 0.03);
    const hwN = half(0) + flare, hwT = half(L) + flare;
    const sweep = (lat, hwE, bow, cr, pw, lim) => {
        const t = Math.min(1, Math.abs(lat) / hwE);
        const u = clamp01((Math.abs(lat) - (hwE - cr)) / Math.max(1e-3, cr));
        return Math.min(lim, bow * Math.pow(t, pw) + cr * (1 - Math.sqrt(Math.max(0, 1 - u * u * 0.97))));
    };
    const bowF = P.bowF ?? 0.09, crF = P.cornerR ?? 0.2, bowR = P.bowR ?? 0.07, crR = P.cornerRT ?? (P.cornerR ?? 0.2) * 0.8;
    const bend = (x, lat) => {
        if (x < fadeF) return x + sweep(lat, hwN, bowF, crF, P.bowP ?? 2.2, fadeF * 0.6) * (1 - sstep(x / fadeF));
        if (x > L - fadeR) return x - sweep(lat, hwT, bowR, crR, P.bowP ?? 2.2, fadeR * 0.6) * (1 - sstep((L - x) / fadeR));
        return x;
    };
    // ------------------------------------------------------------ lines along the side
    const beltF = P.beltF ?? cowlH + 0.01, beltR = P.beltR ?? beltF;
    const beltD = D && D.belt ? smooth(D.belt) : null;
    const belt = beltD || ((x) => beltF + (beltR - beltF) * clamp01((x - cowlX) / Math.max(0.1, rwX - cowlX)) + (P.kick ? P.kick * sstep((x - (rwX - 0.9)) / 0.7) : 0));
    const waistK = P.waistK ?? 0.5;
    const fp = P.fenderPeak || 0;
    const bedX0 = P.bed ? rwX + 0.07 : 1e9;
    const lowIn = P.lowIn ?? (P.flatSides ? 0.012 : 0.04), upIn = P.upIn ?? (P.flatSides ? 0.008 : 0.045);
    const crown = P.crown;
    const crownB = P.crownB ?? 0.045;
    const band = P.flareBand ?? 0.15;
    const railH = P.rail ?? 0.045, railIn = P.railIn ?? 0.055;
    const wsBow = (P.screenBow ?? 0.1) * Math.tan(rad(P.ws)), rwBow = (P.rearBow ?? 0.08) * Math.min(1.2, Math.tan(rad(P.rw)));
    const wellIn = Math.max(0.2, P.track / 2 - P.tw / 2 - 0.07);
    const BS = [0.03, 0.085, 0.16, 0.26, 0.37, 0.49, 0.61, 0.73, 0.85, 0.94, 1];
    // (round 27) a body definition may change the section along the car: keys [x, {lowIn, upIn, crown, crownB, shoulder, tumble, topP}]
    const SECK = ['lowIn', 'upIn', 'crown', 'crownB', 'shoulder', 'tumble', 'topP'];
    const secBase = { lowIn, upIn, crown, crownB, shoulder: P.shoulder, tumble: P.tumble, topP: P.topP ?? 2.3 };
    const secF = {};
    if (D && D.sec) for (const key of SECK) {
        const pts = D.sec.filter((e) => e[1][key] !== undefined).map((e) => [e[0], e[1][key]]);
        if (pts.length) secF[key] = smooth(pts);
    }
    const sec = (key, x) => (secF[key] ? secF[key](x) : secBase[key]);
    const waistD = D && D.waist ? smooth(D.waist) : null, edgeD = D && D.edge ? smooth(D.edge) : null;
    // one cross-section: out[k*2] = half width, out[k*2+1] = height; returns the glasshouse share.
    // info (optional): [0] 1 inside a wheel arch (no skin between the floor and the lip there)
    const ring = (x, out, info) => {
        const hw = half(x), yT = top(x), bl = belt(x);
        const lowIn = sec('lowIn', x), upIn = sec('upIn', x), crown = sec('crown', x), crownB = sec('crownB', x), tumble = Math.tan(rad(sec('tumble', x))), shoulderX = sec('shoulder', x), topPX = sec('topP', x);
        const gh = sstep((yT - bl - 0.015) / 0.05);
        let yB = bot(x);
        const yF = Math.min(yB, sill + 0.02);
        // the edge where the side turns into the bonnet or the boot (or the belt, under the glass)
        let yE = Math.min(bl, edgeD ? Math.min(edgeD(x) + 2 * sstep((x - cowlX) / 0.08) * sstep((rwX - x) / 0.08), yT - 0.004) : yT - crownB * clamp01((yT - yB) / 0.3) + (fp ? fp * Math.exp(-(((x - (x < cowlX ? fax : rax)) / 0.45) ** 2)) : 0));
        // wheel arch
        const dF = Math.abs(x - fax), dR = Math.abs(x - rax), dA = Math.min(dF, dR), ax = dF < dR ? fax : rax;
        let arch = 0, yA = 0;
        if (dA < archR && !noArch) { yA = P.wr + Math.sqrt(archR * archR - dA * dA); arch = sstep((yA - yB) / 0.04); }
        if (arch > 0) {
            // a low bonnet rises over the wheel, as a wing does
            const need = yA + (P.archTop ?? 0.05);
            if (yE < need) yE = need;
        }
        const yLow = arch > 0 ? yB + (Math.max(yA, yB) - yB) * arch : yB;
        if (yE < yLow + 0.02) yE = yLow + 0.02;
        const hh = yE - yLow;
        let yW = waistD ? waistD(x) : yB + (yE - yB) * waistK;
        if (yW < yLow + hh * 0.3) yW = yLow + hh * 0.3;
        if (yW > yE - hh * 0.22) yW = yE - hh * 0.22;
        // floor and sill, or the lip of the arch
        const li = lowIn * clamp01(hh / 0.25);
        out[0] = 0; out[1] = yF;
        out[2] = arch > 0.5 ? Math.min(hw - 0.16, wellIn) : hw - 0.16; out[3] = yF;
        const s2x = hw - 0.065 - li, s2y = yB + 0.002, s3x = hw - 0.02 - li * 0.95, s3y = yB + Math.min(0.03, hh * 0.12), s4x = hw - li * 0.85, s4y = yB + Math.min(0.09, hh * 0.3);
        const y4 = arch > 0 ? s4y + (yLow - s4y) * arch : s4y;
        out[4] = s2x + (hw - 0.032 - s2x) * arch; out[5] = s2y + (yLow - 0.008 - s2y) * arch;
        out[6] = s3x + (hw - 0.007 - s3x) * arch; out[7] = s3y + (yLow - 0.007 - s3y) * arch;
        out[8] = s4x + (hw - s4x) * arch; out[9] = y4;
        const lo = (f) => { const y = y4 + (yW - y4) * f, t = (yW - y) / Math.max(0.02, yW - yB); return [hw - li * t * t * (1 - arch), y]; };
        let p = lo(0.4); out[10] = p[0]; out[11] = p[1];
        p = lo(0.75); out[12] = p[0]; out[13] = p[1];
        out[14] = hw; out[15] = yW;
        const ui = upIn * clamp01(hh / 0.25);
        const hi = (f) => [hw - ui * Math.pow(f, 1.7), yW + (yE - yW) * f];
        p = hi(0.42); out[16] = p[0]; out[17] = p[1];
        p = hi(0.8); out[18] = p[0]; out[19] = p[1];
        const hwE = hw - ui;
        out[20] = hwE; out[21] = yE;
        // flares: the skin stands out round the arch
        if (flare && dA < archR + band) for (let k = 2; k <= 9; k++) {
            const d = Math.hypot(x - ax, out[k * 2 + 1] - P.wr) - archR;
            if (d < band) out[k * 2] += flare * (1 - Math.max(0, d) / band) ** 2;
        }
        if (info) info[0] = arch > 0.5 ? 1 : 0;
        // the upper arc: bonnet, boot or pickup bed, blended into the glasshouse
        const bed = x > bedX0 && x < L - 0.05;
        let cr = crown;
        if (gh > 0) {
            if (x < roofX0 + 0.1) cr += wsBow * sstep((roofX0 + 0.1 - x) / 0.25);
            else if (x > roofX1 - 0.05) cr += rwBow * sstep((x - roofX1 + 0.05) / 0.25);
        }
        const yRoof = yT - cr, hs = Math.max(0.02, yRoof - yE - 0.012);
        const hwG = hwE - shoulderX, rl = clamp01((hs - railH) / hs), hwR = Math.max(0.22, hwG - hs * rl * tumble);
        const hwRoof = Math.max(0.18, hwR - railIn);
        for (let k = 1; k <= 11; k++) {
            let bx, by, gx, gy;
            if (bed) {
                const yBed = yE - P.bed;
                if (k === 1) { bx = hwE - 0.045; by = yE + 0.004; } else if (k === 2) { bx = hwE - 0.06; by = yE - 0.012; } else if (k === 3) { bx = hwE - 0.066; by = yBed + 0.03; }
                else if (k === 4) { bx = hwE - 0.09; by = yBed; } else { bx = (hwE - 0.09) * (1 - (k - 4) / 7); by = yBed; }
            } else {
                const s = BS[k - 1];
                bx = hwE * (1 - s);
                by = yT >= yE ? yE + (yT - yE) * (1 - Math.pow(1 - s, topPX)) : yE + (yT - yE) * sstep(s * 1.5);
            }
            if (gh > 0) {
                if (k === 1) { gx = hwG; gy = yE + 0.012; }
                else if (k === 2) { gx = hwG + (hwR - hwG) * 0.36; gy = yE + 0.012 + hs * rl * 0.36; }
                else if (k === 3) { gx = hwG + (hwR - hwG) * 0.7; gy = yE + 0.012 + hs * rl * 0.7; }
                else if (k === 4) { gx = hwR; gy = yE + 0.012 + hs * rl; }
                else if (k === 5) { gx = hwRoof; gy = yRoof; }
                else { const t = (k - 5) / 6; gx = hwRoof * (1 - t); gy = yRoof + cr * (1 - (1 - t) * (1 - t)); }
                bx += (gx - bx) * gh; by += (gy - by) * gh;
            }
            out[(10 + k) * 2] = bx; out[(10 + k) * 2 + 1] = by;
        }
        return gh;
    };
    // ------------------------------------------------------------ where the glass, the doors and the bumpers are
    const tmp = new Float32Array(NK * 2);
    let dloF = cowlX;
    for (let x = cowlX; x < roofX0 + 0.3; x += 0.01) if (ring(x, tmp) >= 0.999) { dloF = x; break; }
    const d0 = Math.max(fax + archR + 0.06, Math.min(cowlX - 0.02, dloF - 0.3));
    const cabEnd = P.cabEnd ?? (twoBox ? L - tailLean - 0.1 : rwX);      // (round 28: a mid-engined car ends its cabin behind the seats)
    const dEnd = Math.min(rax - archR - 0.05, P.style === 'pickup' ? rwX - 0.06 : 1e9, P.panel ? P.panel : 1e9);
    const doors = [];
    if (cowlX < fax - 0.2 && P.doors) {
        // a cab over or ahead of the front axle: the door is behind the arch if there is room, else over it
        const c0 = dloF + 0.03, c1 = Math.min(c0 + 1.0, roofX1 - 0.08);
        doors.push({ x0: c0, x1: c1 });
        if (P.cab4) doors.push({ x0: c1 + 0.1, x1: Math.min(c1 + 1.0, roofX1 - 0.06) });
    } else if (P.doors === 2) doors.push({ x0: d0, x1: Math.min(dEnd, d0 + (P.doorLen ?? (P.style === 'van' ? 1.05 : 1.3))) });
    else if (P.doors === 4) {
        const mid = d0 + (dEnd - d0) * (P.doorSplit ?? 0.52);
        doors.push({ x0: d0, x1: mid }, { x0: mid, x1: Math.min(rax - archR * 0.35, dEnd + (P.style === 'pickup' ? 0 : 0.2)) });
    }
    const pillars = (P.pillars || []).slice();
    if (doors.length === 2 && !P.cab4) pillars.push(doors[0].x1);
    if (P.cab4) pillars.push(doors[0].x1 + 0.05);
    const dloR = P.panel ? P.panel : (twoBox ? Math.min(rwX, L - tailLean - 0.04) : rwX) - (P.cPillar ?? 0.3);
    // the bumpers: round the corners up to the arches, and across the face below a line
    const bumpF = Math.max(0.12, fax - archR - 0.03), bumpR = Math.min(L - 0.12, rax + archR + 0.03);
    const bumpTopF = P.bumpTopF ?? tipH + (P.noseH - tipH) * 0.42, bumpTopR = P.bumpTopR ?? tailTip + (knee - tailTip) * 0.5;
    const inv = (f, y, x0, x1) => { let a = x0, b = x1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if ((f(m) < y) === (f(x1) > f(x0))) a = m; else b = m; } return (a + b) / 2; };
    const faceF = inv(top, bumpTopF, 0, lean), faceR = inv(top, bumpTopR, L - tailLean, L);
    const lipF = inv(top, P.noseH - 0.012, 0, lean * 1.4 + 0.05);          // where the bonnet's leading edge is
    const dress = D ? bodyDress(D, { K, sstep, clamp01 }) : null;
    return {
        dress, P, L, H, hwMax, sill, fax, rax, archR, cowlX, cowlH, roofX0, roofX1, roofY1, rwX, twoBox, top, bot, half, belt, ring, bend, dloF, dloR, doors, pillars, cabEnd, bumpF, bumpR, bedX0,
        tipH, tailTip, lean, tailLean, chinX, diffX, faceF, faceR, lipF, bumpTopF, bumpTopR, fadeF, fadeR, flare, wellIn, knee, noArch, xMid: P.fo + P.wb / 2,
    };
}

// (round 27) Lines drawn into the surface of a car that has its own body definition (carbodydef.js):
// creases along the side (a ridge, a groove, or a step where the skin below stands out, as over a
// rear haunch) and raised areas on the bonnet or boot (a power dome, a ridge each side). They move
// the points of the finer cross-section (carbody.js), so they need its density to be crisp:
//   lines: [{ y: [[x, height]...], d: depth (m, + out), w: half width (m), kind: 'ridge'|'groove'|'step', below, fade }]
//   tops:  [{ x: [x0, x1], c: lateral centre (m), w: half width, e: edge width, d: height (m, + up), fade }]
//   pockets: [{ x0, x1, y0, y1, lean (the top moved back), d: depth in, e: edge width, dark }]: an intake scooped into the side
// dress(ring, x, base, gh): ring = [lat, y] pairs of the finer section at station x, base = the original
// step of each point (carshape K numbers), gh = the glasshouse share there (tops are not put on glass).
function bodyDress(D, { K, sstep, clamp01 }) {
    const lines = (D.lines || []).map((l) => {
        const ys = smooth(l.y), x0 = l.y[0][0], x1 = l.y[l.y.length - 1][0];
        return { ...l, ys, x0, x1, fade: l.fade ?? 0.15, w: l.w ?? 0.02, kind: l.kind || 'ridge' };
    });
    const pockets = (D.pockets || []).map((q) => ({ lean: 0, e: 0.03, ...q }));
    const tops = (D.tops || []).map((t) => ({ ...t, fade: t.fade ?? 0.12, e: t.e ?? 0.04, c: t.c ?? 0 }));
    const xFade = (x, x0, x1, f) => (x < x0 || x > x1 ? 0 : Math.min(1, sstep((x - x0) / f), sstep((x1 - x) / f)));
    return (r, x, base, gh = 0) => {
        const n = r.length / 2;
        for (const l of lines) {
            const xf = xFade(x, l.x0, l.x1, l.fade);
            if (xf <= 0) continue;
            const yc = l.ys(x);
            for (let i = 0; i < n; i++) {
                const k = base[i];
                if (k < K.ROCKER || k > K.EDGE) continue;
                const t = (r[i * 2 + 1] - yc) / l.w;
                let off = 0;
                if (l.kind === 'step') {
                    if (t < 0) { off = sstep(-t); if (l.below) off *= clamp01(1 - (yc - l.w - r[i * 2 + 1]) / l.below); }
                } else if (Math.abs(t) < 1) off = (1 - Math.abs(t)) ** 2 * (l.kind === 'groove' ? -1 : 1);
                r[i * 2] += off * l.d * xf;
            }
        }
        for (const q of pockets) {
            for (let i = 0; i < n; i++) {
                const k = base[i];
                if (k < K.ROCKER || k > K.EDGE) continue;
                const y = r[i * 2 + 1];
                if (y < q.y0 || y > q.y1) continue;
                const f = (y - q.y0) / (q.y1 - q.y0), xa = q.x0 + q.lean * f, xb = q.x1 + q.lean * f * (q.leanB ?? 1);
                const inside = Math.min(x - xa, xb - x, y - q.y0, q.y1 - y);
                if (inside > 0) r[i * 2] -= q.d * sstep(inside / q.e);
            }
        }
        if (gh < 0.5) for (const t of tops) {
            const xf = xFade(x, t.x[0], t.x[1], t.fade) * (1 - gh * 2);
            if (xf <= 0) continue;
            for (let i = 0; i < n; i++) {
                if (base[i] <= K.EDGE) continue;
                const a = Math.abs(Math.abs(r[i * 2]) - t.c) - t.w;
                if (a < 0) r[i * 2 + 1] += t.d * xf * sstep(-a / t.e);
            }
        }
        return r;
    };
}
