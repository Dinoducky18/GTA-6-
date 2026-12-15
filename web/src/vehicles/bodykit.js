// Body kits: the parts a body shop bolts on (splitters, skirts, diffusers, spoilers and
// wings, bonnets, arch flares, roof scoops and racks, exhaust tips, a bull bar). Each is
// grown from the same body description as the car itself (carshape.js: the roof line,
// the underside, the cross-section at any station, the sweep of the plan), in the
// generator's vertex format (carkit.js), so it sits on the body of every model it fits,
// takes the car's paint and its damage, and is drawn with the car's own material.
//
// Only owned cars carry kits: a kit is a few small meshes hung on the car's panels
// (shell, bumpers, bonnet, boot): it comes off with the bumper it belongs to, swings with
// the bonnet or the boot, is dented where the panel is dented, follows the soft-body cage
// and is put right by a repair (dressKit below). Kits are grown in the worker that grows
// car bodies (carworker.js, carprebuild.js wantKit) and kept by model and kit.

import * as THREE from 'three';
import { PROFILES } from './carprofiles.js';
import { carShape, NK, K } from './carshape.js';
import { usd } from '../game/prices.js';
import { Bucket, tube, LAMPK, code, PAINT, TRIM, CHROME, GLOSSBLK, RUBBER, ALU, C_WHITE, C_DARK, hexCol } from './carkit.js';

// What a kit can have. [option, name, price]
export const KIT_SLOTS = [
    { key: 'front', name: 'Front bumper', opts: [['none', 'Factory', 0], ['lip', 'Lip splitter', 900], ['splitter', 'Race splitter and canards', 2200], ['bull', 'Bull bar', 1200]] },
    { key: 'skirts', name: 'Side skirts', opts: [['none', 'Factory', 0], ['skirts', 'Side skirts', 1100], ['aero', 'Aero skirts', 1800]] },
    { key: 'rear', name: 'Rear bumper', opts: [['none', 'Factory', 0], ['diffuser', 'Diffuser', 1200], ['race', 'Race diffuser', 2400]] },
    { key: 'spoiler', name: 'Spoiler', opts: [['none', 'None', 0], ['lip', 'Lip spoiler', 700], ['ducktail', 'Duck-tail', 1300], ['wing', 'Wing', 2100], ['bigwing', 'Big wing', 3800]] },
    { key: 'bonnet', name: 'Bonnet', opts: [['none', 'Factory', 0], ['vented', 'Vented', 1400], ['scoop', 'Scooped', 1600], ['carbon', 'Carbon', 3200]] },
    { key: 'flares', name: 'Wheel arches', opts: [['none', 'Factory', 0], ['flares', 'Arch flares', 1900]] },
    { key: 'roof', name: 'Roof', opts: [['none', 'Factory', 0], ['scoop', 'Roof scoop', 1200], ['rack', 'Roof rack', 700]] },
    { key: 'exhaust', name: 'Exhaust tips', opts: [['none', 'Factory', 0], ['single', 'Single', 400], ['twin', 'Twin', 700], ['quad', 'Quad', 1100], ['side', 'Side exit', 1500]] },
];
for (const s of KIT_SLOTS) for (const o of s.opts) o[2] = usd('tuning', o[2]);      // (round 31: 2026 dollars, prices.js: x 'tuning')
export const KIT_NONE = Object.fromEntries(KIT_SLOTS.map((s) => [s.key, 'none']));
export function kitPrice(slot, opt) { const s = KIT_SLOTS.find((x) => x.key === slot); const o = s && s.opts.find((x) => x[0] === opt); return o ? o[2] : 0; }
export function kitKey(kit) { return KIT_SLOTS.map((s) => (kit && kit[s.key]) || 'none').join('.'); }
export function hasKit(kit) { return !!kit && KIT_SLOTS.some((s) => kit[s.key] && kit[s.key] !== 'none'); }

// Does this part fit this model?
export function kitFits(id, slot, opt) {
    if (opt === 'none') return true;
    const P = PROFILES[id];
    if (!P) return false;
    const st = P.style, big = st === 'bus' || st === 'truck' || P.L > 6.4 || !!P.box;
    if (big) return slot === 'exhaust' && opt !== 'side';
    const offroad = st === 'suv' || st === 'pickup';
    if (slot === 'front') return opt === 'bull' ? offroad || st === 'van' : st !== 'van';
    if (slot === 'skirts') return st !== 'van' && !P.fenders && !P.cladding;
    if (slot === 'rear') return st !== 'van' && st !== 'pickup';
    if (slot === 'spoiler') {
        if (opt === 'lip') return true;
        if (opt === 'ducktail') return P.boot === 'lid' && !P.bed;
        if (opt === 'wing') return st === 'saloon' || st === 'coupe' || st === 'super' || st === 'hatch';
        if (opt === 'bigwing') return (st === 'saloon' || st === 'coupe' || st === 'super') && P.boot !== 'hatch';
    }
    if (slot === 'bonnet') return st !== 'van' && shapeOf(id).cowlX - shapeOf(id).lipF > 0.55;
    if (slot === 'flares') return !P.fenders && !P.noArch;
    if (slot === 'roof') return !P.open && !P.softTop && (opt !== 'scoop' || (st !== 'van' && st !== 'pickup'));
    if (slot === 'exhaust') return P.engine !== 'electric' && !P.ev;
    return true;
}

// ------------------------------------------------------------------ the shapes
const shapes = new Map();
function shapeOf(id) { if (!shapes.has(id)) shapes.set(id, carShape(PROFILES[id])); return shapes.get(id); }
function kitCtx(id) {
    const P = PROFILES[id], S = shapeOf(id);
    const { xMid, L } = S;
    const warp = (px, pz) => xMid - S.bend(xMid - pz, Math.abs(px));
    let r = null;
    const rings = new Map();      // (sections are asked for at the same stations again and again)
    const ringAt = (x) => {
        const k = Math.round(x * 2000);
        r = rings.get(k);
        if (!r) { r = new Float32Array(NK * 2); S.ring(k / 2000, r); rings.set(k, r); }
        return r;
    };
    // the side of the body at height y, station x (its distance from the middle, -1: none)
    const latAt = (x, y) => {
        ringAt(x);
        let best = -1;
        for (let k = 1; k < NK - 1; k++) {
            const y0 = r[k * 2 + 1], y1 = r[k * 2 + 3];
            if ((y >= y0 && y <= y1) || (y >= y1 && y <= y0)) { const u = Math.abs(y1 - y0) < 1e-6 ? 0 : (y - y0) / (y1 - y0); best = Math.max(best, r[k * 2] + (r[k * 2 + 2] - r[k * 2]) * u); }
        }
        return best;
    };
    // the top surface (bonnet, roof, deck) at distance u from the middle, station x
    const topAt = (x, u) => {
        ringAt(x);
        const a = Math.abs(u);
        for (let k = NK - 2; k >= K.EDGE; k--) {
            const l0 = r[k * 2 + 2], l1 = r[k * 2];        // inner, outer
            if (a >= l0 && a <= l1 + 1e-6) { const t = Math.abs(l1 - l0) < 1e-6 ? 0 : (a - l0) / (l1 - l0); return r[k * 2 + 3] + (r[k * 2 + 1] - r[k * 2 + 3]) * t; }
        }
        return r[K.EDGE * 2 + 1];
    };
    const edgeLat = (x) => { ringAt(x); return r[K.EDGE * 2]; };
    const roofLat = (x) => { ringAt(x); return r[K.ROOF * 2]; };
    const zOf = (x) => xMid - x;
    // the foremost / rearmost station where the body reaches u at height y
    const frontAt = (u, y) => { for (let x = 0; x < Math.min(1.4, L / 2); x += 0.01) if (latAt(x, y) >= Math.abs(u)) return x; return S.chinX; };
    const rearAt = (u, y) => { for (let x = L; x > L - Math.min(1.4, L / 2); x -= 0.01) if (latAt(x, y) >= Math.abs(u)) return x; return L - S.diffX; };
    return { P, S, L, xMid, warp, latAt, topAt, edgeLat, roofLat, zOf, frontAt, rearAt };
}

// both sides of a quad (pieces are thin, and this keeps them right whichever way they are seen)
function dq(bk, a, b, c, d, col, mat) { bk.quad(a, b, c, d, col, mat); bk.quad(a, d, c, b, col, mat); }
// a strip between rows of points (each a polyline across), both sides
function loft(bk, rows, col, mat, closeEnds = false) {
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[i].length - 1; j++) dq(bk, rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j], col, mat);
    if (closeEnds) for (const row of [rows[0], rows[rows.length - 1]]) for (let j = 1; j < row.length - 1; j++) { bk.tri(row[0], row[j], row[j + 1], col, mat); bk.tri(row[0], row[j + 1], row[j], col, mat); }
}
// a box in the body frame, centred at (x, y, z), turned by ry about y and rx about x (both sides of each face)
function boxAt(bk, w, h, d, x, y, z, col, mat, rx = 0, ry = 0) {
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry);
    const P = (px, py, pz) => { const y1 = py * cx - pz * sx, z1 = py * sx + pz * cx; return [x + px * cy + z1 * sy, y + y1, z - px * sy + z1 * cy]; };
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const v = [P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, hh, -hd), P(-hw, hh, -hd), P(-hw, -hh, hd), P(hw, -hh, hd), P(hw, hh, hd), P(-hw, hh, hd)];
    for (const f of [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]]) bk.quad(v[f[0]], v[f[1]], v[f[2]], v[f[3]], col, mat);
}

const DARK = [0.03, 0.03, 0.034];
const CARBON_C = [0.06, 0.062, 0.068];
const WEAVEM = [0, 0.22, 0.3, code(LAMPK.WEAVE)];

function front(c, bk, kind) {
    const { P, S, zOf, frontAt, latAt } = c;
    const hw = P.W / 2;
    if (kind === 'bull') {
        const y0 = S.sill + 0.05, y1 = Math.min(P.noseH + 0.08, S.tipH + 0.45), x = -0.1, ux = hw * 0.42;
        const col = 0x1c1d20;
        for (const s of [1, -1]) bk.geo(tube([[s * ux, y0, zOf(x + 0.08)], [s * ux, y0 + 0.05, zOf(x)], [s * ux, y1 - 0.08, zOf(x)], [s * ux * 0.85, y1, zOf(x + 0.02)], [0, y1 + 0.02, zOf(x + 0.03)]], 0.03, 8, col, TRIM));
        bk.geo(tube([[-ux, (y0 + y1) / 2, zOf(x)], [ux, (y0 + y1) / 2, zOf(x)]], 0.024, 8, col, TRIM));
        bk.geo(tube([[-ux * 0.6, y0 + 0.04, zOf(x)], [ux * 0.6, y0 + 0.04, zOf(x)]], 0.02, 8, col, TRIM));
        return;
    }
    const race = kind === 'splitter';
    const yb = S.bot(S.chinX + 0.04), yp = yb - 0.006, th = race ? 0.014 : 0.01, ext = race ? 0.11 : 0.06;
    const U = hw * (race ? 0.93 : 0.86), n = 18;
    const col = race ? CARBON_C : DARK, mat = race ? WEAVEM : GLOSSBLK;
    const rows = [];
    for (let i = 0; i <= n; i++) {
        const u = -U + 2 * U * i / n, xf = frontAt(u, yb + 0.05);
        // the ends curl back round the corners
        const e = ext * (1 - Math.pow(Math.abs(u) / U, 6) * 0.7);
        rows.push([[u, yp, zOf(xf - e)], [u, yp, zOf(xf + 0.22)], [u, yp - th, zOf(xf + 0.22)], [u, yp - th, zOf(xf - e)], [u, yp, zOf(xf - e)]]);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) dq(bk, rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j], col, mat);
    if (race) {
        // canards on the corners of the bumper
        for (const s of [1, -1]) for (const dy of [0.12, 0.22]) {
            const y = yb + dy, xc = frontAt(hw * 0.92, y) + 0.08, lat = Math.max(0.3, latAt(xc, y));
            const a = [s * (lat - 0.01), y, zOf(xc + 0.1)], b = [s * (lat - 0.01), y + 0.01, zOf(xc - 0.07)], tip = [s * (lat + 0.06), y + 0.03, zOf(xc - 0.02)];
            bk.tri(a, b, tip, col, mat); bk.tri(a, tip, b, col, mat);
        }
    }
}

function skirts(c, bk, kind) {
    const { P, S, zOf, latAt } = c;
    const x0 = S.fax + S.archR + 0.05, x1 = S.rax - S.archR - 0.05;
    if (x1 - x0 < 0.3) return;
    const aero = kind === 'aero', n = 10;
    for (const s of [1, -1]) {
        const rows = [];
        for (let i = 0; i <= n; i++) {
            const x = x0 + (x1 - x0) * i / n;
            let lat = latAt(x, S.sill + 0.07);
            if (lat < 0) lat = S.half(x);
            const out = aero ? 0.05 : 0.03, dn = aero ? 0.06 : 0.04;
            rows.push([[s * (lat - 0.03), S.sill + 0.14, zOf(x)], [s * (lat + 0.01), S.sill + 0.12, zOf(x)], [s * (lat + out), S.sill + 0.02, zOf(x)], [s * (lat + out - 0.01), S.sill - dn, zOf(x)], [s * (lat - 0.08), S.sill - dn - 0.01, zOf(x)]]);
        }
        loft(bk, rows, C_WHITE, PAINT, true);
        if (aero) {
            // a winglet ahead of the rear wheel
            const x = x1 - 0.02, lat = Math.max(0.3, latAt(x, S.sill + 0.07));
            const a = [s * (lat + 0.04), S.sill - 0.05, zOf(x - 0.25)], b = [s * (lat + 0.04), S.sill - 0.05, zOf(x)], tip = [s * (lat + 0.04), S.sill + 0.12, zOf(x)];
            bk.tri(a, b, tip, CARBON_C, WEAVEM); bk.tri(a, tip, b, CARBON_C, WEAVEM);
        }
    }
}

function rear(c, bk, kind) {
    const { P, S, L, zOf, rearAt } = c;
    const race = kind === 'race';
    const yb = S.bot(L - S.diffX - 0.06), U = P.W / 2 * (race ? 0.86 : 0.74), n = 14;
    const col = race ? CARBON_C : DARK, mat = race ? WEAVEM : GLOSSBLK;
    const kick = race ? 0.1 : 0.07, len = race ? 0.6 : 0.45;
    const rows = [];
    for (let i = 0; i <= n; i++) {
        const u = -U + 2 * U * i / n, xr = rearAt(u, yb + 0.06);
        rows.push([[u, yb - 0.01, zOf(xr - len)], [u, yb - 0.004, zOf(xr - len * 0.5)], [u, yb + kick, zOf(xr + 0.03)]]);
    }
    loft(bk, rows, col, mat);
    const fins = race ? [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75] : [-0.6, -0.2, 0.2, 0.6];
    for (const f of fins) {
        const u = f * U, xr = rearAt(u, yb + 0.06);
        const a = [u, yb - 0.004, zOf(xr - len * 0.5)], b = [u, yb + kick, zOf(xr + 0.03)], d = [u, yb - 0.025, zOf(xr - len * 0.4)], e = [u, yb + kick - 0.05, zOf(xr + 0.03)];
        dq(bk, a, b, e, d, col, mat);
    }
}

// the rear edge of the boot deck (x) and its height
function deckEdge(c) {
    const { S, L } = c;
    let hi = 0;
    for (let x = S.rwX + 0.05; x < L; x += 0.01) hi = Math.max(hi, S.top(x));
    let xe = L - 0.1;
    for (let x = L; x > S.rwX; x -= 0.005) if (S.top(x) > hi - 0.03) { xe = x; break; }
    return { xe, y: S.top(xe), hi };
}

function spoiler(c, bk, kind) {
    const { P, S, zOf, topAt, edgeLat, roofLat } = c;
    const hatch = P.boot === 'hatch' || P.boot === 'tailgate' || S.twoBox;
    if (hatch || P.style === 'suv' || P.style === 'van' || P.style === 'pickup') {
        // a roof spoiler over the rear window
        if (P.bed) {
            // a pickup: a lip on the cab's roof
        }
        const x0 = S.roofX1 - 0.04, big = kind === 'wing';
        const len = big ? 0.3 : 0.18, U = Math.max(0.3, roofLat(S.roofX1 - 0.05) - 0.02), n = 10;
        const rows = [];
        for (let i = 0; i <= n; i++) {
            const u = -U + 2 * U * i / n, y0 = topAt(x0, u) + 0.004;
            rows.push([[u, y0, zOf(x0)], [u, y0 + 0.012, zOf(x0 + len * 0.6)], [u, y0 - (big ? 0.01 : 0.025), zOf(x0 + len)], [u, y0 - (big ? 0.03 : 0.04), zOf(x0 + len * 0.85)]]);
        }
        loft(bk, rows, C_WHITE, PAINT);
        if (big) for (const s of [1, -1]) {
            const y0 = topAt(x0, U) + 0.004;
            dq(bk, [s * U, y0, zOf(x0 + 0.02)], [s * U, y0 + 0.05, zOf(x0 + len * 0.6)], [s * U, y0 - 0.01, zOf(x0 + len)], [s * U, y0 - 0.06, zOf(x0 + len * 0.7)], C_WHITE, PAINT);
        }
        return;
    }
    const { xe } = deckEdge(c);
    const U = Math.max(0.35, edgeLat(xe - 0.06) - 0.05), n = 14;
    if (kind === 'lip' || kind === 'ducktail') {
        const duck = kind === 'ducktail';
        const back = duck ? 0.26 : 0.08, rise = duck ? 0.075 : 0.035, over = duck ? 0.06 : 0.035;
        const rows = [];
        for (let i = 0; i <= n; i++) {
            const u = -U + 2 * U * i / n, yb = topAt(xe - back, u) + 0.003, ye = topAt(xe - 0.01, u);
            const k = 1 - Math.pow(Math.abs(u) / U, 4) * 0.5;
            rows.push([[u, yb, zOf(xe - back)], [u, (yb + ye) / 2 + rise * 0.35 * k, zOf(xe - back * 0.4)], [u, ye + rise * k, zOf(xe + over)], [u, ye - 0.01, zOf(xe + over * 0.6)], [u, ye - 0.03, zOf(xe - 0.02)]]);
        }
        loft(bk, rows, C_WHITE, PAINT, true);
        return;
    }
    // a wing on uprights
    const big = kind === 'bigwing';
    const span = Math.min(P.W / 2 - (big ? 0.02 : 0.1), U + (big ? 0.18 : 0.08)), chord = big ? 0.34 : 0.26, h = big ? 0.34 : 0.2;
    const xw = xe - (big ? 0.2 : 0.16);
    const yd = topAt(xw, 0), yw = yd + h;
    const colB = big ? CARBON_C : C_WHITE, matB = big ? WEAVEM : PAINT;
    // the blade: a cambered section, thicker at the front
    const sec = [[0, 0.0], [0.18, 0.022], [0.5, 0.026], [1, 0.006], [0.55, -0.004], [0.15, -0.01], [0, 0.0]];
    const rows = [];
    for (let i = 0; i <= 8; i++) {
        const u = -span + 2 * span * i / 8;
        rows.push(sec.map(([t, dy]) => [u, yw + dy * (big ? 1.3 : 1) - t * 0.04, zOf(xw - chord * 0.55 + t * chord)]));
    }
    loft(bk, rows, colB, matB);
    if (big) {
        // a second element behind and above the first
        const rows2 = [];
        for (let i = 0; i <= 8; i++) {
            const u = -span + 2 * span * i / 8;
            rows2.push(sec.map(([t, dy]) => [u, yw + 0.06 + dy * 0.8 - t * 0.05, zOf(xw + chord * 0.35 + t * chord * 0.45)]));
        }
        loft(bk, rows2, colB, matB);
    }
    // end plates
    for (const s of [1, -1]) {
        const ep = big ? 0.16 : 0.09;
        dq(bk, [s * span, yw - ep * 0.6, zOf(xw - chord * 0.6)], [s * span, yw + ep * 0.6, zOf(xw - chord * 0.6)], [s * span, yw + ep * 0.7, zOf(xw + chord * (big ? 0.85 : 0.5))], [s * span, yw - ep * 0.5, zOf(xw + chord * (big ? 0.85 : 0.5))], big ? CARBON_C : DARK, big ? WEAVEM : GLOSSBLK);
    }
    // uprights
    const ux = Math.min(span * 0.62, U * 0.7);
    for (const s of [1, -1]) {
        const y0 = topAt(xw, ux) - 0.005;
        boxAt(bk, 0.014, yw - y0, big ? 0.16 : 0.12, s * ux, (y0 + yw) / 2, zOf(xw), DARK, GLOSSBLK, big ? -0.25 : -0.12);
    }
}

function bonnet(c, bk, kind) {
    const { S, zOf, topAt, edgeLat } = c;
    const b0 = S.lipF + 0.06, b1 = S.cowlX - 0.08;
    if (b1 - b0 < 0.3) return;
    const at = (f) => b0 + (b1 - b0) * f;
    if (kind === 'carbon') {
        const nx = 14, nu = 12, rows = [];
        for (let i = 0; i <= nx; i++) {
            const x = at(0.02 + 0.96 * i / nx), U = Math.max(0.2, edgeLat(x) - 0.04), row = [];
            for (let j = 0; j <= nu; j++) { const u = -U + 2 * U * j / nu; row.push([u, topAt(x, u) + 0.004, zOf(x)]); }
            rows.push(row);
        }
        for (let i = 0; i < nx; i++) for (let j = 0; j < nu; j++) { const a = rows[i][j], b = rows[i][j + 1], c2 = rows[i + 1][j + 1], d = rows[i + 1][j]; bk.quad(a, b, c2, d, CARBON_C, WEAVEM); }
        return;
    }
    if (kind === 'vented') {
        // two louvred vents: grille surface with bars from its uv
        const GR = [0, 0.6, 0.2, code(LAMPK.GRILLE, 0)];
        for (const s of [1, -1]) {
            const nx = 5, nu = 4, pts = [];
            for (let i = 0; i <= nx; i++) {
                const x = at(0.32 + 0.38 * i / nx), E = edgeLat(x), row = [];
                for (let j = 0; j <= nu; j++) { const u = s * (E * (0.2 + 0.32 * j / nu)); const p = [u, topAt(x, u) + 0.004, zOf(x)]; p[3] = j / nu; p[4] = i / nx; row.push(p); }
                pts.push(row);
            }
            for (let i = 0; i < nx; i++) for (let j = 0; j < nu; j++) { const a = pts[i][j], b = pts[i][j + 1], c2 = pts[i + 1][j + 1], d = pts[i + 1][j]; dq(bk, a, b, c2, d, [0.05, 0.05, 0.055], GR); }
        }
        return;
    }
    // scoop: a raised air scoop, open at the front
    const xs0 = at(0.18), xs1 = at(0.72), n = 8;
    const W = Math.min(0.3, edgeLat(xs0) * 0.42);
    const rows = [];
    for (let i = 0; i <= n; i++) {
        const f = i / n, x = xs0 + (xs1 - xs0) * f, h = 0.075 * (1 - f) + 0.012;
        const w = W * (1 - 0.25 * f);
        rows.push([[-w * 1.15, topAt(x, w * 1.15) - 0.005, zOf(x)], [-w * 0.92, topAt(x, w) + h, zOf(x)], [w * 0.92, topAt(x, w) + h, zOf(x)], [w * 1.15, topAt(x, w * 1.15) - 0.005, zOf(x)]]);
    }
    loft(bk, rows, C_WHITE, PAINT);
    // the dark mouth
    const y0 = topAt(xs0, 0), h0 = 0.087;
    dq(bk, [-W * 0.85, y0 + 0.004, zOf(xs0 - 0.003)], [W * 0.85, y0 + 0.004, zOf(xs0 - 0.003)], [W * 0.85, y0 + h0 - 0.008, zOf(xs0 - 0.003)], [-W * 0.85, y0 + h0 - 0.008, zOf(xs0 - 0.003)], [0.01, 0.01, 0.012], RUBBER);
}

function flares(c, bk) {
    const { P, S, zOf, latAt } = c;
    const n = 12;
    for (const ax of [S.fax, S.rax]) for (const s of [1, -1]) {
        const a0 = Math.asin(Math.max(-0.95, Math.min(0, (S.sill - P.wr) / S.archR)));
        const rows = [];
        for (let i = 0; i <= n; i++) {
            const a = a0 + (i / n) * (Math.PI - 2 * a0), ca = Math.cos(a), sa = Math.sin(a);
            // the flare stands out most over the wheel and dies away at its ends
            const k = Math.pow(Math.sin(Math.PI * i / n), 0.6), R0 = S.archR + 0.004, R1 = S.archR + 0.03 + 0.07 * k;
            const x0 = ax - R0 * ca, y0 = P.wr + R0 * sa, x1 = ax - R1 * ca, y1 = P.wr + R1 * sa;
            let l0 = latAt(x0, Math.min(y0, S.belt(x0) - 0.05)); if (l0 < 0) l0 = S.half(x0) + S.flare;
            let l1 = latAt(x1, Math.min(y1, S.belt(x1) - 0.04)); if (l1 < 0) l1 = l0;
            rows.push([[s * (l0 - 0.02), y0, zOf(x0)], [s * (l0 + 0.06 * k), y0, zOf(x0)], [s * (l0 + 0.065 * k), (y0 + y1) / 2, zOf((x0 + x1) / 2)], [s * (l1 + 0.004), y1, zOf(x1)]]);
        }
        loft(bk, rows, C_WHITE, PAINT);
    }
}

function roof(c, bk, kind) {
    const { S, zOf, topAt, roofLat } = c;
    const r0 = S.roofX0, r1 = S.roofX1;
    if (r1 - r0 < 0.4) return;
    if (kind === 'rack') {
        const U = Math.max(0.25, roofLat((r0 + r1) / 2) * 0.82), xa = r0 + 0.12, xb = r1 - 0.08;
        const col = 0x1b1c1f;
        for (const s of [1, -1]) {
            const pts = [];
            for (let i = 0; i <= 6; i++) { const x = xa + (xb - xa) * i / 6; pts.push([s * U, topAt(x, U) + 0.055, zOf(x)]); }
            bk.geo(tube(pts, 0.014, 6, col, TRIM));
            for (const x of [xa + 0.02, xb - 0.02]) bk.geo(tube([[s * U, topAt(x, U) - 0.005, zOf(x)], [s * U, topAt(x, U) + 0.055, zOf(x)]], 0.012, 6, col, TRIM));
        }
        for (let i = 0; i < 3; i++) { const x = xa + (xb - xa) * (0.15 + 0.35 * i); const y = topAt(x, U) + 0.07; bk.geo(tube([[-U - 0.03, y, zOf(x)], [U + 0.03, y, zOf(x)]], 0.012, 6, 0x9aa0a6, ALU)); }
        return;
    }
    // a scoop at the front of the roof
    const xs0 = r0 + 0.08, xs1 = Math.min(r1 - 0.05, xs0 + 0.42), W = 0.15, n = 6;
    const rows = [];
    for (let i = 0; i <= n; i++) {
        const f = i / n, x = xs0 + (xs1 - xs0) * f, h = 0.06 * (1 - f) + 0.01;
        rows.push([[-W * 1.2, topAt(x, W * 1.2) - 0.004, zOf(x)], [-W, topAt(x, W) + h, zOf(x)], [W, topAt(x, W) + h, zOf(x)], [W * 1.2, topAt(x, W * 1.2) - 0.004, zOf(x)]]);
    }
    loft(bk, rows, C_WHITE, PAINT);
    const y0 = topAt(xs0, 0);
    dq(bk, [-W * 0.9, y0 + 0.004, zOf(xs0 - 0.002)], [W * 0.9, y0 + 0.004, zOf(xs0 - 0.002)], [W * 0.9, y0 + 0.064, zOf(xs0 - 0.002)], [-W * 0.9, y0 + 0.064, zOf(xs0 - 0.002)], [0.01, 0.01, 0.012], RUBBER);
}

function exhaust(c, bkR, bkS, kind) {
    const { P, S, L, zOf, latAt } = c;
    const tip = (bk, a, b, r) => {
        bk.geo(tube([a, b], r, 12, 0xd6dade, CHROME));
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
        bk.geo(tube([[b[0] - dx / l * 0.03, b[1] - dy / l * 0.03, b[2] - dz / l * 0.03], [b[0] - dx / l * 0.002, b[1] - dy / l * 0.002, b[2] - dz / l * 0.002]], r * 0.8, 12, 0x050505, RUBBER, true));
    };
    if (kind === 'side') {
        const x = S.rax - S.archR - 0.18, y = S.sill + 0.02;
        for (const s of [1, -1]) { const lat = Math.max(0.3, latAt(x, S.sill + 0.06)); tip(bkS, [s * (lat - 0.15), y, zOf(x)], [s * (lat + 0.03), y, zOf(x)], 0.042); }
        return;
    }
    const ey = P.exhaustY ?? S.sill + 0.045, z = zOf(L - S.tailLean * 0.55);
    const side = (P.exhaust && P.exhaust[0] < 0) ? -1 : 1;
    const hw = P.W / 2 * 0.86;
    const lats = kind === 'single' ? [side * 0.62] : kind === 'twin' ? [0.62, -0.62] : [0.68, 0.5, -0.5, -0.68];
    const r = kind === 'single' ? 0.058 : kind === 'quad' ? 0.04 : 0.05;
    for (const a of lats) tip(bkR, [a * hw, ey, z + 0.16], [a * hw, ey, z - 0.075], r);
}

// The kit's pieces for one model: { panel: geometry } (shell, bumperF, bumperR, bonnet, boot).
// `panels` says which panels the model has as separate parts (the rest go on the shell).
export function buildKit(id, kit, panels = null) {
    if (!PROFILES[id] || !hasKit(kit)) return {};
    const c = kitCtx(id), P = c.P;
    const has = (name) => (panels ? panels.includes(name) : true);
    const B = {};
    const bk = (panel) => { const p = has(panel) ? panel : 'shell'; return B[p] || (B[p] = new Bucket(c.warp)); };
    const on = (slot) => kit[slot] && kit[slot] !== 'none' && kitFits(id, slot, kit[slot]);
    if (on('front')) front(c, bk('bumperF'), kit.front);
    if (on('skirts')) skirts(c, bk('shell'), kit.skirts);
    if (on('rear')) rear(c, bk('bumperR'), kit.rear);
    if (on('spoiler')) spoiler(c, bk(P.boot === 'tailgate' || P.bed ? 'shell' : 'boot'), kit.spoiler);
    if (on('bonnet')) bonnet(c, bk('bonnet'), kit.bonnet);
    if (on('flares')) flares(c, bk('shell'));
    if (on('roof')) roof(c, bk('shell'), kit.roof);
    if (on('exhaust')) exhaust(c, bk('bumperR'), bk('shell'), kit.exhaust);
    const out = {};
    for (const [name, b] of Object.entries(B)) if (b.count) out[name] = b.geometry();
    return out;
}

// as data for the worker's message, and back
export function packKit(geos) {
    const data = {}, transfer = [];
    for (const [name, g] of Object.entries(geos)) {
        data[name] = {};
        for (const [k, a] of Object.entries(g.attributes)) { data[name][k] = { array: a.array, itemSize: a.itemSize }; transfer.push(a.array.buffer); }
    }
    return { data, transfer };
}
export function unpackKit(data) {
    const out = {};
    for (const [name, attrs] of Object.entries(data || {})) {
        const g = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(a.array, a.itemSize));
        g.computeBoundingSphere();
        out[name] = g;
    }
    return out;
}

// ------------------------------------------------------------------ on a car
const _cache = new Map();          // `${id}|${kitKey}` -> { panel: geometry }
export function cachedKit(id, kit) { return _cache.get(id + '|' + kitKey(kit)) || null; }
export function keepKit(id, kit, geos) {
    _cache.set(id + '|' + kitKey(kit), geos);
    if (_cache.size > 24) { const k = _cache.keys().next().value; for (const g of Object.values(_cache.get(k))) g.dispose(); _cache.delete(k); }
}

function dentKit(geo, base, lp, ld, amount, radius) {
    const pos = geo.attributes.position.array;
    const R = radius || 0.55 + amount * 2.2, R2 = R * R, maxIn = 0.3;
    let hit = false;
    for (let i = 0; i < pos.length; i += 3) {
        const dx = base[i] - lp.x, dy = base[i + 1] - lp.y, dz = base[i + 2] - lp.z;
        const d2 = dx * dx + dy * dy * 1.6 + dz * dz;
        if (d2 > R2) continue;
        hit = true;
        const f = 1 - Math.sqrt(d2) / R;
        const push = amount * f * f * (0.8 + 0.4 * Math.sin(base[i] * 37 + base[i + 2] * 23));
        pos[i] += ld.x * push; pos[i + 1] += (ld.y - 0.25) * push * 0.4; pos[i + 2] += ld.z * push;
        const ox = pos[i] - base[i], oy = pos[i + 1] - base[i + 1], oz = pos[i + 2] - base[i + 2], ol = Math.hypot(ox, oy, oz);
        if (ol > maxIn) { const k = maxIn / ol; pos[i] = base[i] + ox * k; pos[i + 1] = base[i + 1] + oy * k; pos[i + 2] = base[i + 2] + oz * k; }
    }
    if (hit) geo.attributes.position.needsUpdate = true;
}

// The soft-body solver's lattice (cage.js bindLattice) for the kit, and skinning to it.
function skinKit(car, cage, h, bindLattice) {
    const key = h.dims.join('x') + ':' + h.cageRest.length;
    for (const m of car.kitMeshes || []) {
        const kd = m.userData.kit;
        if (!kd.bind || kd.bindKey !== key) { kd.bind = bindLattice(h.dims, h.cageRest, kd.base); kd.bindKey = key; }
        const { idx, w } = kd.bind, base = kd.base, out = m.geometry.attributes.position.array, n = base.length / 3;
        for (let v = 0; v < n; v++) {
            let dx = 0, dy = 0, dz = 0;
            for (let k = 0; k < 8; k++) { const wt = w[v * 8 + k]; if (wt === 0) continue; const o = idx[v * 8 + k] * 3; dx += (cage[o] - h.cageRest[o]) * wt; dy += (cage[o + 1] - h.cageRest[o + 1]) * wt; dz += (cage[o + 2] - h.cageRest[o + 2]) * wt; }
            out[v * 3] = base[v * 3] + dx; out[v * 3 + 1] = base[v * 3 + 1] + dy; out[v * 3 + 2] = base[v * 3 + 2] + dz;
        }
        m.geometry.attributes.position.needsUpdate = true;
    }
}

// Hang a kit's pieces ({ panel: geometry }, from buildKit) on a car, in place of any it had.
// The pieces are copied (each car dents its own). Hooks the car's dent, repair and cage
// once, so the kit takes the damage the body takes.
export function dressKit(car, geos, bindLattice) {
    for (const m of car.kitMeshes || []) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); }
    car.kitMeshes = [];
    if (!car.body) return;
    for (const [panel, g0] of Object.entries(geos || {})) {
        const part = panel !== 'shell' && car.parts ? car.parts[panel] : null;
        const parent = part ? part.glbBody || part.mesh : car.body;      // (round 29: on a model's own panel where the car has one)
        const g = g0.clone();
        const m = new THREE.Mesh(g, car.material);
        m.castShadow = true; m.receiveShadow = car.body.receiveShadow;
        m.name = 'kit:' + panel;
        m.userData.kit = { panel, base: Float32Array.from(g.attributes.position.array) };
        g.userData.own = true;
        parent.add(m);
        car.kitMeshes.push(m);
        // a part that has come off takes its kit with it
        if (part && part.gone) m.visible = false;
    }
    if (car.kitHooked) return;
    car.kitHooked = true;
    const dent = car.dent.bind(car);
    car.dent = (lp, ld, amount, radius = 0) => {
        dent(lp, ld, amount, radius);
        if (amount <= 0.002) return;
        for (const m of car.kitMeshes) dentKit(m.geometry, m.userData.kit.base, lp, ld, amount, radius);
    };
    const repair = car.repair.bind(car);
    car.repair = () => {
        repair();
        for (const m of car.kitMeshes) { m.geometry.attributes.position.array.set(m.userData.kit.base); m.geometry.attributes.position.needsUpdate = true; }
        if (car.afterRepair) car.afterRepair();
    };
    if (car.setCage && bindLattice) {
        const setCage = car.setCage;
        car.setCage = (cage, h) => { setCage(cage, h); skinKit(car, cage, h, bindLattice); };
    }
}

void hexCol; void C_DARK;
