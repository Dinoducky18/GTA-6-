// New York's street fabric (round 23): the small things that make a block look like New York, set by rule on the right
// kinds of building and district, and drawn as pieces of the building kit (world/kit/: one shared mesh, near the camera
// only, inside the kit's triangle budget; no new material, texture or draw call).
//
//   stoops          brownstone steps with iron railings up to the door of low brick houses (the old quarters, the
//                   blocks, and the belt's Uptown and Brooklyn rows that stand for Harlem, the Upper West and East Side
//                   and brownstone Brooklyn)
//   fire escapes    iron landings and a drop ladder up the street front of brick walk-ups (four to seven storeys),
//                   turned with their building like every kit piece (kit/rules.js put())
//   sidewalk sheds  green plywood sheds on posts over the pavement in front of some buildings, a few with a pipe
//                   scaffold up the front
//   subway stairs   a stair head on the pavement near a corner: green railings and two globe lamps
//   steam           orange-and-white steam stacks and pavement vents; the steam itself is the game's smoke puffs
//                   (game/carfx.js), let out by runtime.js from the few nearest the camera
//
// Plain data and plain arithmetic: node.js runs it too (the tests). Nothing here imports three.js.
import { addPiece, KIT_EXTRA } from '../../kit/names.js';
import { KIT_CITY } from '../../kit/rules.js';
import { FAC, FAC_INFO, SHOP_H } from '../../styles.js';
import { frontFace } from '../../interiors/layout.js';
import { CITY } from '../../../core/city.js';

// ---------------------------------------------------------------- the pieces (kit space: x along the wall, y up, z out)
// A mesh made of eight-cornered blocks: each block's corners in the order of a box
// (x0y0z0, x1y0z0, x1y1z0, x0y1z0, x0y0z1, x1y0z1, x1y1z1, x0y1z1); every vertex gets the block's colour (linear rgb)
// and material numbers [roughness, metalness, glow, tint mask].
const FACES = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
function mesher() {
    const pos = [], nrm = [], col = [], mat = [];
    const tri = (a, b, c, rgb, m) => {
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
        nx /= l; ny /= l; nz /= l;
        for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nrm.push(nx, ny, nz); col.push(rgb[0], rgb[1], rgb[2]); mat.push(m[0], m[1], m[2], m[3]); }
    };
    const block = (P, rgb, m, skipBottom = true) => {
        FACES.forEach((f, i) => {
            if (skipBottom && i === 2) return;
            // (the faces are wound so that their normals point out of the block)
            tri(P[f[0]], P[f[2]], P[f[1]], rgb, m); tri(P[f[0]], P[f[3]], P[f[2]], rgb, m);
        });
    };
    const box = (x0, y0, z0, x1, y1, z1, rgb, m, skipBottom) => block([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], rgb, m, skipBottom);
    // a bar of square section t from point a to point b
    const bar = (a, b, t, rgb, m) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1;
        // two directions square to the bar
        let ux, uy, uz; if (Math.abs(dy / L) < 0.9) { ux = -dz; uy = 0; uz = dx; } else { ux = 1; uy = 0; uz = 0; }
        const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
        let vx = (dy * uz - dz * uy) / L, vy = (dz * ux - dx * uz) / L, vz = (dx * uy - dy * ux) / L;
        const h = t / 2, c = (p, s, r) => [p[0] + (ux * s + vx * r) * h, p[1] + (uy * s + vy * r) * h, p[2] + (uz * s + vz * r) * h];
        block([c(a, -1, -1), c(a, 1, -1), c(a, 1, 1), c(a, -1, 1), c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1)], rgb, m, false);
        void vx; void vy; void vz;
    };
    // an upright prism of n sides (a post, a globe, a stack), foot at (x, y, z)
    const prism = (x, y, z, r0, r1, h, n, rgb, m, cap = true) => {
        for (let k = 0; k < n; k++) {
            const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
            const p0 = [x + Math.cos(a0) * r0, y, z + Math.sin(a0) * r0], p1 = [x + Math.cos(a1) * r0, y, z + Math.sin(a1) * r0];
            const q0 = [x + Math.cos(a0) * r1, y + h, z + Math.sin(a0) * r1], q1 = [x + Math.cos(a1) * r1, y + h, z + Math.sin(a1) * r1];
            tri(p0, q0, q1, rgb, m); tri(p0, q1, p1, rgb, m);
            if (cap && r1 > 0.001) tri([x, y + h, z], q1, q0, rgb, m);
        }
    };
    const done = () => ({ n: pos.length / 3, pos: new Float32Array(pos), nrm: new Float32Array(nrm), col: new Float32Array(col), mat: new Float32Array(mat) });
    return { box, bar, prism, done };
}

// colours (linear) and materials
const lin = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const STONE = lin(0x6e4a3a), STONE_D = lin(0x553628), IRON = lin(0x1a1c1e), GREEN = lin(0x1f4a2c), GREEN_D = lin(0x18301e), PLY = lin(0x2e5a36);
const PIPE = lin(0x8c9096), PLANK = lin(0x8a6a44), DARK = lin(0x0c0d0e), GLOBE = lin(0x58d070), ORANGE = lin(0xe8601a), WHITE = lin(0xe8e6e0), GRATE = lin(0x2a2b2c), LAMP = lin(0xfff0c8);
const M_STONE = [0.85, 0, 0, 1], M_IRON = [0.5, 0.75, 0, 0], M_PAINT = [0.6, 0.1, 0, 0], M_GLOW = [0.3, 0, 1, 0], M_PIPE = [0.45, 0.8, 0, 0], M_WOOD = [0.9, 0, 0, 0];

// the sizes the rules and the tests need
export const STOOP = { w: 2.1, out: 2.9, rise: 1.5 };
export const SHED = { bay: 2.4, out: 2.5, h: 3.3 };
export const SCAF = { bay: 2.4, level: 2.0, out: 1.05 };
export const SUBWAY = { w: 2.2, len: 4.6 };

function stoopPiece() {
    const g = mesher(), W = STOOP.w / 2, n = 7, rise = STOOP.rise / n, tread = (STOOP.out - 1.0) / n;
    g.box(-W, 0, 0, W, STOOP.rise, 1.0, STONE, M_STONE);
    for (let k = 0; k < n; k++) g.box(-W, k * rise, 1.0, W, (k + 1) * rise, 1.0 + (n - k) * tread, k % 2 ? STONE : STONE_D, M_STONE);
    // the cheek walls each side, stepped down with the stair
    for (const s of [-1, 1]) {
        g.box(s > 0 ? W : -W - 0.16, 0, 0, s > 0 ? W + 0.16 : -W, STOOP.rise + 0.25, 1.0, STONE_D, M_STONE);
        for (let k = 0; k < 3; k++) g.box(s > 0 ? W : -W - 0.16, 0, 1.0 + k * 0.62, s > 0 ? W + 0.16 : -W, STOOP.rise + 0.2 - (k + 1) * 0.42, 1.0 + (k + 1) * 0.62, STONE_D, M_STONE);
        // the iron railing: a newel at the foot, a sloping hand rail, balusters
        const x = s * (W + 0.08), top0 = STOOP.rise + 0.95, top1 = rise + 0.95, z1 = STOOP.out - 0.12;
        g.prism(x, 0, z1, 0.06, 0.05, top1 + 0.12, 6, IRON, M_IRON);
        g.bar([x, top0, 0.05], [x, top0, 1.0], 0.05, IRON, M_IRON);
        g.bar([x, top0, 1.0], [x, top1, z1], 0.05, IRON, M_IRON);
        for (let k = 0; k <= 5; k++) {
            const t = k / 5, zz = 1.0 + (z1 - 1.0) * t, yTop = top0 + (top1 - top0) * t, yFoot = Math.max(0, STOOP.rise + 0.2 - (Math.floor((zz - 1.0) / 0.62) + 1) * 0.42);
            g.bar([x, yFoot, zz], [x, yTop, zz], 0.025, IRON, M_IRON);
        }
    }
    return g.done();
}

// one bay of a sidewalk shed: the deck, the green fascia, a post at its left end, a lamp under it
function shedPiece(withPost) {
    const g = mesher(), B = SHED.bay / 2, O = SHED.out, H = SHED.h;
    g.box(-B, H - 0.3, 0.02, B, H, O, PLY, M_WOOD, false);
    g.box(-B, H - 0.85, O - 0.08, B, H + 0.45, O, GREEN, M_PAINT, false);
    g.box(-B, H, 0.02, B, H + 0.45, 0.1, GREEN_D, M_PAINT, false);
    g.box(-0.25, H - 0.36, O * 0.5 - 0.1, 0.25, H - 0.3, O * 0.5 + 0.1, LAMP, M_GLOW, false);
    for (const z of [0.25, O - 0.15]) if (withPost) g.box(-B, 0, z - 0.06, -B + 0.12, H - 0.3, z + 0.06, GREEN_D, M_PAINT);
    if (withPost) g.bar([-B + 0.06, 0.2, O - 0.15], [-B + 0.06, H - 0.4, 0.4], 0.05, GREEN_D, M_PAINT);
    return g.done();
}
function shedPost() {
    const g = mesher(), O = SHED.out, H = SHED.h;
    for (const z of [0.25, O - 0.15]) g.box(-0.06, 0, z - 0.06, 0.06, H - 0.3, z + 0.06, GREEN_D, M_PAINT);
    return g.done();
}
// one bay and one level of a pipe scaffold standing against the wall (its foot at y 0)
function scaffoldPiece() {
    const g = mesher(), B = SCAF.bay / 2, L = SCAF.level, O = SCAF.out;
    for (const x of [-B + 0.05, B - 0.05]) for (const z of [0.18, O]) g.bar([x, 0, z], [x, L, z], 0.06, PIPE, M_PIPE);
    for (const z of [0.18, O]) g.bar([-B, L - 0.05, z], [B, L - 0.05, z], 0.05, PIPE, M_PIPE);
    g.bar([-B, 1.0, O], [B, 1.0, O], 0.04, PIPE, M_PIPE);
    g.bar([-B + 0.05, 0.05, O], [B - 0.05, L - 0.1, O], 0.04, PIPE, M_PIPE);
    g.box(-B, L - 0.05, 0.16, B, L + 0.03, O + 0.02, PLANK, M_WOOD, false);
    return g.done();
}
// a subway stair head: local x across, z along; the dark well in the middle, railings round three sides, the globes at the open end
function subwayPiece() {
    const g = mesher(), W = SUBWAY.w / 2, L = SUBWAY.len / 2;
    g.box(-W + 0.12, 0, -L + 0.12, W - 0.12, 0.03, L, DARK, [0.95, 0, 0, 0], false);
    // the first steps going down into the dark
    for (let k = 0; k < 3; k++) g.box(-W + 0.14, 0.031, L - 0.35 - k * 0.32, W - 0.14, 0.034, L - 0.3 - k * 0.32, lin(0x4a4a48), M_STONE, false);
    g.box(-W, 0, -L, W, 0.25, -L + 0.12, GREEN_D, M_PAINT);
    for (const s of [-1, 1]) g.box(s > 0 ? W - 0.12 : -W, 0, -L, s > 0 ? W : -W + 0.12, 0.25, L, GREEN_D, M_PAINT);
    // the railings: posts and two rails
    const rail = (a, b) => { g.bar([a[0], 1.05, a[1]], [b[0], 1.05, b[1]], 0.06, GREEN, M_PAINT); g.bar([a[0], 0.6, a[1]], [b[0], 0.6, b[1]], 0.04, GREEN, M_PAINT); };
    const corners = [[-W + 0.06, L - 0.05], [-W + 0.06, -L + 0.06], [W - 0.06, -L + 0.06], [W - 0.06, L - 0.05]];
    for (let k = 0; k < 3; k++) rail(corners[k], corners[k + 1]);
    for (const [x, z] of corners) g.prism(x, 0.25, z, 0.05, 0.05, 0.85, 6, GREEN, M_PAINT);
    for (const s of [-1, 1]) for (let k = 1; k < 4; k++) g.prism(s * (W - 0.06), 0.25, -L + (2 * L) * k / 4, 0.03, 0.03, 0.8, 4, GREEN, M_PAINT);
    // the lamp posts and their globes at the open end
    for (const s of [-1, 1]) {
        const x = s * (W - 0.06), z = L - 0.05;
        g.prism(x, 0.25, z, 0.07, 0.05, 2.25, 8, GREEN, M_PAINT);
        g.prism(x, 2.45, z, 0.12, 0.24, 0.12, 10, GREEN, M_PAINT, false);
        g.prism(x, 2.57, z, 0.24, 0.24, 0.26, 10, GLOBE, M_GLOW, false);
        g.prism(x, 2.83, z, 0.24, 0.05, 0.18, 10, GLOBE, M_GLOW);
    }
    return g.done();
}
// an orange-and-white steam stack over a pavement grating (its top at STACK_H)
export const STACK_H = 3.6;
function stackPiece() {
    const g = mesher();
    g.box(-0.7, 0, -0.5, 0.7, 0.04, 0.5, GRATE, M_IRON, false);
    g.prism(0, 0.04, 0, 0.42, 0.36, 0.3, 10, ORANGE, M_PAINT);
    const bands = 7, h = (STACK_H - 0.5) / bands;
    for (let k = 0; k < bands; k++) g.prism(0, 0.34 + k * h, 0, 0.34, 0.34, h, 10, k % 2 ? WHITE : ORANGE, M_PAINT, false);
    g.prism(0, 0.34 + bands * h, 0, 0.36, 0.3, STACK_H - 0.34 - bands * h, 10, ORANGE, M_PAINT, false);
    return g.done();
}
// a pavement vent: a grating in a frame
function ventPiece() {
    const g = mesher();
    g.box(-0.75, 0, -0.45, 0.75, 0.035, 0.45, IRON, M_IRON, false);
    for (let k = 0; k < 7; k++) g.box(-0.66 + k * 0.2, 0.035, -0.38, -0.6 + k * 0.2, 0.05, 0.38, GRATE, M_IRON, false);
    return g.done();
}

export const NP = {};
function register(name, l0) { NP[name] = addPiece(name); KIT_EXTRA.set(name, [l0, l0]); }
register('nyStoop', stoopPiece());
register('nyShed', shedPiece(true));
register('nyShedPost', shedPost());
register('nyScaffold', scaffoldPiece());
register('nySubway', subwayPiece());
register('nyStack', stackPiece());
register('nyVent', ventPiece());
// (the shared kit's iron fire escape and its drop ladder)
const P_FIRE = addPiece('fireEscape'), P_LADDER = addPiece('fireLadder');

// ---------------------------------------------------------------- what each building gets
// The chunk (below) marks a building with b.ny: { stoop, fire, shed, scaf } once it knows its district and the room in
// front of it; the kit's rule then puts the pieces on the face its door is on, through the kit's own put() (so they turn
// with the building, kit_turn).
const BRICK = new Set([FAC.BRICK_RED, FAC.BRICK_BROWN]);
const fr = (v) => v - Math.floor(v);
// where along the front (0 to W) the stoop stands: the door's bay, as the shader paints it
const stoopAt = (W, bayW) => { const nb = Math.max(1, Math.floor(W / bayW + 0.5)); return (Math.floor((nb - 1) * 0.5) + 0.5) * (W / nb); };
// the stretch of the front the shed covers: [from, to] along it
const shedSpan = (W) => { const n = Math.max(1, Math.floor((W - 0.6) / SHED.bay)), a0 = (W - n * SHED.bay) / 2; return [a0, a0 + n * SHED.bay, n]; };
function nyKit(b, front, s, out, put) {
    const ny = b.ny;
    if (!ny) return;
    const Hh = b.h - b.bury, W = front === 0 || front === 2 ? b.w : b.d, seed = b.seed;
    const tag = (o, what) => { o.ny = what; return o; };
    // the stoop: at the door (the middle bay of the front, as the shader paints it)
    if (ny.stoop) {
        tag(put(out, b, front, stoopAt(W, s.bayW), 0, 0, NP.nyStoop, 1, 1, 1, fr(seed * 31.7) < 0.3 ? [1.6, 1.5, 1.4] : null), 'stoop');
    }
    // the fire escape up the front: landings at every storey from the second, in the bays either side of the door
    if (ny.fire) {
        const fh = s.floorH, fx = W * (fr(seed * 17.3) < 0.5 ? 0.27 : 0.73), sy = fh / 3.4;
        let first = true;
        for (let k = 1; 0.4 + k * fh < Hh - 0.6; k++) {
            const ly = 0.4 + k * fh;
            if (ly <= SHOP_H - 0.6) continue;
            tag(put(out, b, front, fx, ly - fh + 0.08 * sy, 0, P_FIRE, 1, sy, 1, null), 'fire');
            if (first) { tag(put(out, b, front, fx + 0.6, ly - 2.45, 0, P_LADDER, 1, 1, 1, null, { near: true }), 'ladder'); first = false; }
        }
    }
    // the sidewalk shed along the front (bays of 2.4 m, the posts at the kerb side), and a scaffold up it on some
    if (ny.shed) {
        const [a0, , n] = shedSpan(W);
        for (let i = 0; i < n; i++) tag(put(out, b, front, a0 + (i + 0.5) * SHED.bay, 0, 0, NP.nyShed, 1, 1, 1, null), 'shed');
        tag(put(out, b, front, a0 + n * SHED.bay - 0.06, 0, 0, NP.nyShedPost, 1, 1, 1, null), 'shedpost');
        if (ny.scaf) {
            const levels = Math.min(ny.scaf, Math.floor((Hh - SHED.h - 0.5) / SCAF.level));
            for (let j = 0; j < levels; j++) for (let i = 0; i < n; i++) tag(put(out, b, front, a0 + (i + 0.5) * SHED.bay, SHED.h + 0.45 + j * SCAF.level, 0, NP.nyScaffold, 1, 1, 1, null), 'scaffold');
        }
    }
}
// (every city's module is loaded whichever city is played: the rule is New York's only when New York is played)
if (CITY === 'newyork') KIT_CITY.after = nyKit;

// ---------------------------------------------------------------- the rules, per chunk of the map
// the district kinds of each thing (the belt's Uptown and Brooklyn are 'blocks': Harlem, the Upper West and East Side,
// brownstone Brooklyn)
const STOOP_KINDS = new Set(['old', 'blocks']);
const FIRE_KINDS = new Set(['old', 'blocks', 'midtown']);
const SHED_KINDS = new Set(['towers', 'midtown', 'blocks', 'old']);
const SUBWAY_KINDS = new Set(['towers', 'midtown', 'old', 'blocks']);
const STEAM_KINDS = new Set(['towers', 'midtown']);
const ROAD_W = [18.4, 11.6, 6, 8, 17, 6, 8.4];

// (round 23, a fix) No tree reaches into a deck: none is planted under a bridge's or a viaduct's deck, or beside one with
// its crown at the deck's height (the tree by New York's longest bridge stood at deck height). world/lots.js tree() asks this
// of every tree it plants (index.js noTree). DECK_TREES.n: how many were left out (for the tests).
export const DECK_TREES = { n: 0 };
export function noTreeByDeck(plan, x, z, y, s = 1) {
    if (!plan.deckAt) return false;
    const top = y + 13 * s;
    for (let k = 0; k < 5; k++) {
        const dx = k === 1 ? 2.5 : k === 2 ? -2.5 : 0, dz = k === 3 ? 2.5 : k === 4 ? -2.5 : 0, d = plan.deckAt(x + dx, z + dz);
        if (d > y - 2.5 && d < top) { DECK_TREES.n++; return true; }
    }
    return false;
}
// The steam sources of the chunks built so far, by the chunk's key: [{ x, y, z, k: 0 vent, 1 stack }] (runtime.js lets the steam out)
export const STEAM = new Map();

// the point `out` metres in front of face f of box b, `a` along it from its middle
function facePt(b, f, a, out) {
    const half = f === 0 || f === 2 ? b.d / 2 : b.w / 2;
    const n = [[0, -1], [1, 0], [0, 1], [-1, 0]][f], t = [[1, 0], [0, 1], [-1, 0], [0, -1]][f];
    let dx = n[0] * (half + out) + t[0] * a, dz = n[1] * (half + out) + t[1] * a;
    if (b.rot) { const c = Math.cos(b.rot), q = Math.sin(b.rot), x0 = dx; dx = x0 * c + dz * q; dz = -x0 * q + dz * c; }
    return [b.x + dx, b.z + dz];
}
// inside a box's footprint (grown by m)?
function inBox(b, x, z, m) {
    const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), dx = x - b.x, dz = z - b.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) <= b.w / 2 + m && Math.abs(lz) <= b.d / 2 + m;
}

// Called from index.js chunk() for every chunk of the map.
export function fabricChunk({ G, ch, hsh }) {
    const plan = G.plan, boxes = ch.boxes || [];
    // in the roadway (any street's carriageway at ground level, or a junction's corner)?
    const inRoad = (x, z, m) => {
        const nr = plan.nearestRoad(x, z, 30);
        if (!nr) return false;
        for (const id of [nr.edge.a, nr.edge.b]) { const n = plan.nodes[id]; if (n.junction && Math.hypot(n.x - x, n.z - z) < Math.max(n.hx, n.hz) + 2 + m) return true; }
        return nr.dist < ROAD_W[nr.edge.cls] / 2 + m;
    };
    const hitBox = (x, z, m, self) => { for (const o of boxes) if (o !== self && inBox(o, x, z, m)) return true; return false; };
    // the things already standing on the pavement (lamps, trees, hydrants, bins, posts)
    const posts = [];
    for (const t of ch.trees || []) posts.push(t.x, t.z, 1.2);
    for (const p of ch.props || []) posts.push(p.x, p.z, 0.7);
    for (const c of ch.cyl || []) if (c.r < 0.6) posts.push(c.x, c.z, 0.5);
    const nearPost = (x, z, r) => { for (let i = 0; i < posts.length; i += 3) if (Math.hypot(posts[i] - x, posts[i + 1] - z) < posts[i + 2] + r) return true; return false; };
    // the room in front of face f of box b over [a0, a1] along it (from its middle) and out to `out`: clear of the road, of
    // every building (this chunk's, and the map's in the chunks round it) and of the pavement's posts, and the ground level
    // with the building's foot
    const tidy = plan.tidy;
    const roomy = (b, f, a0, a1, out, foot) => {
        const na = Math.max(2, Math.ceil((a1 - a0) / 1.2));
        for (let ia = 0; ia <= na; ia++) for (const o of [0.05, out * 0.5, out]) {
            const a = a0 + (a1 - a0) * ia / na, [x, z] = facePt(b, f, a, o);
            // (the roadway is looked for at the outer edge, every second sample, and at the two wall corners: a road nearer the
            // wall than the outer edge would cross one of them)
            const road = (o === out && (ia & 1) === 0) || (o === out && ia === na) || (o === 0.05 && (ia === 0 || ia === na));
            if ((road && inRoad(x, z, 0.4)) || hitBox(x, z, 0.15, b) || (tidy && tidy.inMapBuilding(x, z, foot, -0.15) && !inBox(b, x, z, 0.3))) return false;
            if (Math.abs(G.H(x, z) - foot) > 0.2) return false;
        }
        for (const a of [a0, a1]) { const [x, z] = facePt(b, f, a, out); if (nearPost(x, z, 0.4)) return false; }
        return true;
    };
    for (const b of boxes) {
        if (b.id === undefined && b.lot === undefined) continue;
        const Hh = b.h - (b.bury || 0);
        if (Hh < 6 || b.w < 5 || b.d < 5 || b.ruin) continue;
        const kind = plan.kind(b.x, b.z), k = (b.id !== undefined ? b.id : Math.floor(b.x * 7 + b.z * 13)) & 0xffff;
        const shop = (b.flags & 1) === 1, brick = BRICK.has(b.style);
        // (the cheap tests first: the kind of building and district and the building's own number; the street and the
        // buildings round it are looked at only for what passes them)
        const wStoop = brick && !shop && STOOP_KINDS.has(kind) && Hh <= 20 && hsh(k, 61) < 0.7;
        const wFire = brick && FIRE_KINDS.has(kind) && Hh >= 11 && Hh <= 26 && hsh(k, 62) < 0.6;
        const wShed = SHED_KINDS.has(kind) && Hh >= 9 && hsh(k, 63) < 0.07;
        if (!wStoop && !wFire && !wShed) { delete b.ny; continue; }
        const front = frontFace(plan, b), W = front === 0 || front === 2 ? b.w : b.d, foot = b.y0 + (b.bury || 0);
        const ny = {};
        // the stoop: a low brick house or walk-up (two to five storeys) of the brownstone quarters, no shop below
        if (wStoop && W >= 5 && W <= 30) {
            const a = stoopAt(W, FAC_INFO[b.style].bayW) - W / 2;
            if (roomy(b, front, a - STOOP.w / 2 - 0.3, a + STOOP.w / 2 + 0.3, STOOP.out + 0.3, foot)) ny.stoop = true;
        }
        // the fire escape: a brick walk-up of four to seven storeys
        if (wFire && W >= 7) ny.fire = true;
        // the sidewalk shed (and a scaffold on some): about one building in fourteen
        if (wShed && !ny.stoop && W >= 8 && W <= 70 && roomy(b, front, shedSpan(W)[0] - W / 2 - 0.1, shedSpan(W)[1] - W / 2 + 0.1, SHED.out + 0.4, foot)) {
            ny.shed = true;
            if (hsh(k, 64) < 0.5 && Hh > 14) ny.scaf = 2 + Math.floor(hsh(k, 65) * 3);
            delete ny.fire;      // (a front fire escape's ladder would come down through the shed)
        }
        if (ny.stoop || ny.fire || ny.shed) b.ny = ny; else delete b.ny;
    }
    // ---- subway stairs and steam, on the pavements near junctions
    const steam = [];
    const kit = G.C.kit;
    for (const n of ch.nodes || []) {
        if (!n.miami || !n.junction || n.edges.length < 3) continue;
        const kind = plan.kind(n.x, n.z);
        const hk = (Math.floor(n.x) * 73856093 ^ Math.floor(n.z) * 19349663) & 0xffff;
        const wantSub = SUBWAY_KINDS.has(kind) && hsh(hk, 71) < (kind === 'towers' ? 0.3 : 0.16);
        const wantSteam = STEAM_KINDS.has(kind) && hsh(hk, 72) < 0.35;
        if (!wantSub && !wantSteam) continue;
        // try each arm and side in turn, from a hashed start
        const arms = n.edges.map((i) => plan.edges[i]).filter((e) => !e.fw && !e.span && !e.tube && !e.cut && e.len > 30);
        let placedSub = !wantSub, placedSteam = !wantSteam;
        for (let t = 0; t < arms.length * 2 && !(placedSub && placedSteam); t++) {
            const e = arms[(t + Math.floor(hsh(hk, 73) * 8)) % arms.length], side = t & 1 ? 1 : -1;
            const o = plan.nodes[e.a === n.id ? e.b : e.a], L = Math.hypot(o.x - n.x, o.z - n.z) || 1, ux = (o.x - n.x) / L, uz = (o.z - n.z) / L;
            const off = ROAD_W[e.cls] / 2 + 1.75, along = Math.max(n.hx || 6, n.hz || 6) + (placedSub ? 7 : 11);
            const x = n.x + ux * along - uz * off * side, z = n.z + uz * along + ux * off * side;
            if (!placedSub) {
                const yaw = Math.atan2(ux, uz) + (side > 0 ? Math.PI : 0);
                // the four corners and the middle, clear of the road, of buildings and of posts, on level ground
                const c = Math.cos(yaw), s = Math.sin(yaw), pts = [[0, 0]];
                for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push([a * (SUBWAY.w / 2 + 0.2), d * (SUBWAY.len / 2 + 0.2)]);
                const g0 = G.H(x, z);
                let ok = true;
                for (const [lx, lz] of pts) { const px = x + lx * c + lz * s, pz = z - lx * s + lz * c; if (inRoad(px, pz, 0.3) || hitBox(px, pz, 0.6, null) || nearPost(px, pz, 0.4) || Math.abs(G.H(px, pz) - g0) > 0.2) { ok = false; break; } }
                if (ok) { kit.push({ p: NP.nySubway, x, y: g0, z, yaw: yaw + (side > 0 ? 0 : 0), sx: 1, sy: 1, sz: 1, tint: null, w: 0, near: false, on: false, rad: 4, ny: 'subway' }); posts.push(x, z, 2.6); placedSub = true; continue; }
            }
            if (!placedSteam) {
                const g0 = G.H(x, z), stack = hsh(hk, 74) < 0.45;
                let ok = true;
                for (const [dx, dz] of [[0, 0], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]]) { const px = x + dx, pz = z + dz; if (inRoad(px, pz, 0.3) || hitBox(px, pz, 0.5, null) || nearPost(px, pz, 0.3) || Math.abs(G.H(px, pz) - g0) > 0.15) { ok = false; break; } }
                if (ok) {
                    kit.push({ p: stack ? NP.nyStack : NP.nyVent, x, y: g0, z, yaw: Math.atan2(ux, uz), sx: 1, sy: 1, sz: 1, tint: null, w: 0, near: false, on: false, rad: 3, ny: stack ? 'stack' : 'vent' });
                    steam.push({ x, y: g0 + (stack ? STACK_H : 0.05), z, k: stack ? 1 : 0 });
                    posts.push(x, z, 1.0); placedSteam = true;
                }
            }
        }
    }
    STEAM.set(ch.key, steam);
}
