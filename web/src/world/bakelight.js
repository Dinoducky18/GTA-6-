// Baked building lighting (round 12): light that is worked out once, when a chunk of the
// land is put on screen, and costs almost nothing per frame.
//
// The buildings are one instanced mesh of boxes (world/buildings.js, world/pbr/facade.js),
// so a building's "vertex colours" are per-instance numbers. For every wall of every box
// this module looks round the chunk once and stores, in two floats per box (aBake, aBakeB),
// what a shader cannot know on its own:
//   - the street canyon: the building across the street (its height and how far away),
//     from which the shader works out, per pixel and by height, how much sky the wall
//     sees: walls at the foot of a narrow street are darker, the tops of towers are open;
//   - inside corners: whether another building stands against the wall's left or right
//     edge (a dark crease down the corner);
//   - the ground in front: street, grass, sand or water, whose colour the sun bounces up
//     onto the lower floors by day (warm off a pavement, green off a lawn, bright off sand);
//   - the street lamp nearest the wall: where along the wall, how high, how strong and its
//     colour (sodium, LED, mixed), drawn at night as a soft pool of light on the facade.
// Plus, by building type (a small table, BAKE.uBkStyle): the night glow each kind of
// building gives off round its foot: a lit lobby on offices and towers, coloured uplights
// on Art Deco and hotels, a porch light by a house's door, a wall lamp on a shed.
//
// The shader side is BAKE_GLSL (two functions); the two facade materials call it. The
// per-frame work is three uniforms written by render/nightlights.js (the sun's colour
// and strength for the bounce, the night for the lamps), shared by every program. No new
// draw call, no new pass, no new texture.
//
// Packing (24-bit integers in floats, exact): aBake[face] = H | D << 6 | U << 11 | S << 17 | LH << 21
//   H  height of the building across, above this wall's foot, 2 m steps (0..63)
//   D  its distance, 2 m steps (0..30; 31 = nothing across within 60 m)
//   U  the lamp's place along the wall (0..63 of the width)    S  its strength (0 none, 1..15)
//   LH the lamp's height above the foot, 2 + 2 * LH metres
// aBakeB = per face 6 bits (face f at bit 6 f): corner left | corner right << 1 | ground << 2 | lamp colour << 4
// Faces are numbered as the facade shader's vFaceId: 0 -z, 1 +x, 2 +z, 3 -x (in the box's own frame).

import * as THREE from 'three';
import { FAC, FAC_LAYERS } from './styles.js';

// The shared uniforms (one set for every program that uses them).
export const BAKE = {
    uBkOn: { value: 1 },                       // 0: as before round 12 (for before / after pictures; a uniform, no recompile)
    uBkSun: { value: new THREE.Vector3() },    // the sun's light for the bounce (colour * strength * height of the sun)
    uBkNight: { value: 0 },                    // 0 day .. 1 night: the lamps' pools and the buildings' night glow
    uBkStyle: { value: [] },                   // per facade style: night glow colour (rgb) and kind (w)
    uBkGround: { value: [new THREE.Vector3(0.30, 0.28, 0.25), new THREE.Vector3(0.16, 0.24, 0.10), new THREE.Vector3(0.62, 0.55, 0.42), new THREE.Vector3(0.25, 0.42, 0.50)] },
};
export const BAKE_STATS = { chunks: 0, boxes: 0, ms: 0, lastMs: 0, lamps: 0, canyons: 0, corners: 0, slices: 0, maxSlice: 0 };

// Night glow by building type. kind: 0 none, 1 lobby (lit ground floor band), 2 uplights (coloured wash from
// the foot), 3 porch light by the front door, 4 a wall lamp over the doors of a shed
const GLOW = [];
{
    const set = (ids, r, g, b, k) => { for (const i of ids) GLOW[i] = [r, g, b, k]; };
    set([FAC.GLASS_BLUE, FAC.GLASS_TEAL, FAC.OFFICE, FAC.DARK_GOLD, FAC.MODERN, FAC.CONCRETE], 1.0, 0.86, 0.64, 1);
    set([FAC.DECO, FAC.HOTEL], 1.0, 0.55, 0.75, 2);
    set([FAC.HOUSE, FAC.RANCH, FAC.HOUSE_BRICK, FAC.STUCCO, FAC.WOOD, FAC.BRICK_RED, FAC.BRICK_BROWN], 1.0, 0.72, 0.42, 3);
    set([FAC.METAL_SHED, FAC.FACTORY, FAC.HANGAR, FAC.FARM_SHED, FAC.BARN, FAC.SILO, FAC.PETROL, FAC.STRIP_MALL], 1.0, 0.66, 0.32, 4);
    for (let i = 0; i < FAC_LAYERS; i++) BAKE.uBkStyle.value.push(new THREE.Vector4(...(GLOW[i] || [0, 0, 0, 0])));
}

const GRASS = new Set(['suburb', 'village', 'golf', 'villas', 'ridge', 'farm', 'forest', 'woods', 'town', 'civic', 'swamp', 'glades', 'rural']);
const SAND = new Set(['beach', 'keys', 'deco']);
const LAMP_KIND = { lamp: 1, flood: 3.2, canopy: 1.4 };

// What lies in front of a wall: 0 street, 1 grass, 2 sand, 3 water
function groundAt(plan, x, z) {
    try {
        if (plan.heightAt(x, z) < 0.15) return 3;
        const k = plan.kind(x, z);
        return k === 'sea' ? 3 : SAND.has(k) ? 2 : GRASS.has(k) ? 1 : 0;
    } catch (e) { return 0; }
}

// A box in its own frame: centre, half sizes, the unit vectors of its x and z sides.
function frame(b) {
    const r = b.rot || 0, c = Math.cos(r), s = Math.sin(r);
    // three.js rotation about +y: local x -> (c, 0, -s), local z -> (s, 0, c)
    return { x: b.x, z: b.z, hx: b.w / 2, hz: b.d / 2, ax: c, az: -s, bx: s, bz: c, g: b.y0 + (b.bury || 0), top: b.y0 + b.h };
}

// Faces in the shader's numbering: outward normal and tangent (the direction x grows along the wall, as the shader's vFac.x)
// (face 0: normal -z, x runs along -local x; face 1: +x, x along -z; face 2: +z, x along +x; face 3: -x, x along +z)
const FACES = [
    { n: [0, -1], t: [-1, 0], half: 'hz', span: 'hx' },
    { n: [1, 0], t: [0, -1], half: 'hx', span: 'hz' },
    { n: [0, 1], t: [1, 0], half: 'hz', span: 'hx' },
    { n: [-1, 0], t: [0, 1], half: 'hx', span: 'hz' },
];

// Bake one chunk's boxes (writes b._bk = [4 floats] and b._bkB). C: the chunk's content
// (boxes, lights); lampColour(plan, lamp): render/nightlights.js's (passed in: no import cycle).
// A 16 m grid of the chunk's boxes and lamps; the buildings near a box are gathered once for
// its four walls. Resumable: with maxMs it stops when that much time is spent and returns
// false, and the next call goes on where it stopped (the city's streaming gives each frame
// 2.5 ms in all: world/stream.js; the bake must not take a frame's whole share). True when done.
const G = 16;
const gkey = (i, j) => (i + 4096) * 8192 + (j + 4096);
function prepare(C) {
    const boxes = C.boxes || [], grid = new Map(), lgrid = new Map();
    const F = boxes.map(frame);
    for (let k = 0; k < boxes.length; k++) {
        const f = F[k], r = Math.hypot(f.hx, f.hz);
        const i0 = Math.floor((f.x - r) / G), i1 = Math.floor((f.x + r) / G), j0 = Math.floor((f.z - r) / G), j1 = Math.floor((f.z + r) / G);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const kk = gkey(i, j); let a = grid.get(kk); if (!a) grid.set(kk, a = []); a.push(k); }
    }
    for (const l of C.lights || []) {
        if (!LAMP_KIND[l.kind]) continue;
        const kk = gkey(Math.floor(l.x / G), Math.floor(l.z / G));
        let a = lgrid.get(kk); if (!a) lgrid.set(kk, a = []); a.push(l);
    }
    return { k: 0, F, grid, lgrid, seen: new Uint32Array(boxes.length), stamp: 0, ms: 0, out: { lamps: 0, canyons: 0, corners: 0 } };
}
export function bakeChunk(plan, C, lampColour = null, maxMs = Infinity) {
    const t0 = performance.now();
    const boxes = C.boxes || [];
    if (!boxes.length) return true;
    if (!C._bkState) {
        C._bkState = prepare(C);
        // (the grid of a big chunk is a slice of its own)
        if (performance.now() - t0 > maxMs * 0.5) { BAKE_STATS.slices = (BAKE_STATS.slices || 0) + 1; BAKE_STATS.maxSlice = Math.max(BAKE_STATS.maxSlice || 0, performance.now() - t0); C._bkState.ms += performance.now() - t0; return false; }
    }
    const S = C._bkState;
    const { F, grid, lgrid, seen, out } = S;
    const cand = [], lamps = [];
    for (; S.k < boxes.length; S.k++) {
        if ((S.k & 3) === 0 && S.k > 0 && performance.now() - t0 > maxMs) break;
        const k = S.k, b = boxes[k], f = F[k];
        // the buildings and lamps that can matter to any of its walls: within 62 m of its sides
        const R = Math.hypot(f.hx, f.hz) + 62;
        cand.length = 0; lamps.length = 0;
        S.stamp++;
        const i0 = Math.floor((f.x - R) / G), i1 = Math.floor((f.x + R) / G), j0 = Math.floor((f.z - R) / G), j1 = Math.floor((f.z + R) / G);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const a = grid.get(gkey(i, j));
            if (a) for (const o of a) { if (o !== k && seen[o] !== S.stamp) { seen[o] = S.stamp; cand.push(o); } }
        }
        {
            const L = Math.hypot(f.hx, f.hz) + 19, li0 = Math.floor((f.x - L) / G), li1 = Math.floor((f.x + L) / G), lj0 = Math.floor((f.z - L) / G), lj1 = Math.floor((f.z + L) / G);
            for (let i = li0; i <= li1; i++) for (let j = lj0; j <= lj1; j++) { const a = lgrid.get(gkey(i, j)); if (a) for (const l of a) lamps.push(l); }
        }
        const bk = [0, 0, 0, 0];
        let bkB = 0;
        for (let fi = 0; fi < 4; fi++) {
            const FF = FACES[fi];
            // the face's outward normal and tangent in the world
            const nx = FF.n[0] * f.ax + FF.n[1] * f.bx, nz = FF.n[0] * f.az + FF.n[1] * f.bz;
            const tx = FF.t[0] * f.ax + FF.t[1] * f.bx, tz = FF.t[0] * f.az + FF.t[1] * f.bz;
            const half = f[FF.half], span = f[FF.span];
            // the wall's middle, at its foot
            const cx = f.x + nx * half, cz = f.z + nz * half;
            // ---- the building across, and inside corners
            let bestH = 0, bestD = 62, bestA = 0, cl = 0, cr = 0;
            for (const o of cand) {
                const g = F[o];
                // the other box in this face's frame: along the normal (out) and the tangent (along)
                const rx = g.x - cx, rz = g.z - cz;
                const out_ = rx * nx + rz * nz;
                const eN = Math.abs(g.hx * (g.ax * nx + g.az * nz)) + Math.abs(g.hz * (g.bx * nx + g.bz * nz));
                const near = out_ - eN, far = out_ + eN;          // its range in front of the wall
                if (far < 0.8 || near > 62) continue;
                const along = rx * tx + rz * tz;
                const eT = Math.abs(g.hx * (g.ax * tx + g.az * tz)) + Math.abs(g.hz * (g.bx * tx + g.bz * tz));
                const lo = along - eT, hi = along + eT;          // its range along the wall
                const hgt = g.top - f.g;
                if (hgt < 1.5) continue;
                // across the street: in front, overlapping the middle half of the wall
                if (near > 0.3 && lo < span * 0.5 && hi > -span * 0.5) {
                    const ang = Math.atan2(Math.min(hgt, 126), Math.max(near, 1));
                    if (ang > bestA) { bestA = ang; bestH = hgt; bestD = near; }
                }
                // against an edge: it sticks out in front of the wall and touches the wall's end
                if (near < 0.6) {
                    if (hi > -span - 0.4 && lo < -span + 0.4 && lo > -span - 30) cl = 1;     // x = 0 end (tangent -)
                    if (lo < span + 0.4 && hi > span - 0.4 && hi < span + 30) cr = 1;       // x = W end
                }
            }
            const H = Math.min(63, Math.round(bestH / 2)), D = bestD >= 61 ? 31 : Math.min(30, Math.round(bestD / 2));
            if (D < 31) out.canyons++;
            if (cl || cr) out.corners++;
            // ---- the nearest street lamp in front of the wall
            let lu = 0, ls = 0, lh = 0, lc = 0, bestW = 0;
            for (const l of lamps) {
                const rx = l.x - cx, rz = l.z - cz;
                const out_ = rx * nx + rz * nz;
                if (out_ < 0.3 || out_ > 16) continue;
                const along = rx * tx + rz * tz;
                if (along < -span - 3 || along > span + 3) continue;
                const big = l.kind === 'flood' ? 3.2 : l.kind === 'canopy' ? 1.4 : l.small ? 0.4 : 1;
                const w = big / (1 + out_ * out_ * 0.05);
                if (w > bestW) {
                    bestW = w;
                    lu = Math.max(0, Math.min(63, Math.round((along + span) / (2 * span) * 63)));
                    lh = Math.max(0, Math.min(7, Math.round(((l.y - f.g) - 2) / 2)));
                    const col = lampColour ? lampColour(plan, l) : [1, 0.6, 0.28];
                    lc = col[2] > 0.95 ? 1 : col[2] > 0.5 ? 2 : 0;      // 0 sodium, 1 LED, 2 mixed
                }
            }
            if (bestW > 0) { ls = Math.max(1, Math.min(15, Math.round(bestW * 11))); out.lamps++; }
            const gr = groundAt(plan, cx + nx * 3, cz + nz * 3);
            bk[fi] = H | (D << 6) | (lu << 11) | (ls << 17) | (lh << 21);
            bkB += (cl | (cr << 1) | (gr << 2) | (lc << 4)) * Math.pow(2, 6 * fi);
        }
        b._bk = bk; b._bkB = bkB;
    }
    const ms = performance.now() - t0;
    S.ms += ms;
    BAKE_STATS.slices = (BAKE_STATS.slices || 0) + 1;
    BAKE_STATS.maxSlice = Math.max(BAKE_STATS.maxSlice || 0, ms);
    if (S.k < boxes.length) return false;
    BAKE_STATS.chunks++; BAKE_STATS.boxes += boxes.length; BAKE_STATS.ms += S.ms; BAKE_STATS.lastMs = S.ms;
    BAKE_STATS.lamps += out.lamps; BAKE_STATS.canyons += out.canyons; BAKE_STATS.corners += out.corners;
    C._bkState = null;
    return true;
}

// The per-instance attributes of the buildings' field (NearField extra). A box not baked
// (made after the chunk, a one-off) reads "open, no lamp, street".
export const BAKE_EXTRA = [
    { name: 'aBake', size: 4, fill: (b, a, o) => { const k = b._bk; if (k) { a[o] = k[0]; a[o + 1] = k[1]; a[o + 2] = k[2]; a[o + 3] = k[3]; } else { a[o] = a[o + 1] = a[o + 2] = a[o + 3] = 31 << 6; } } },
    { name: 'aBakeB', size: 1, fill: (b, a, o) => { a[o] = b._bkB || 0; } },
];
// The empty attributes on the geometry (world/buildings.js buildBuildings).
export function addBakeAttributes(geo, n) {
    geo.setAttribute('aBake', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    geo.setAttribute('aBakeB', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
}

// ---------------------------------------------------------------- the shader side
// Vertex: after vFaceId is known. Decodes this face's numbers into two flat varyings.
export const BAKE_VERT_DECL = /* glsl */`
    attribute vec4 aBake; attribute float aBakeB;
    flat varying vec4 vBk; flat varying vec4 vBk2;`;
export const BAKE_VERT = /* glsl */`
    {
        int fi = int(vFaceId + 0.5);
        float p = fi == 0 ? aBake.x : fi == 1 ? aBake.y : fi == 2 ? aBake.z : aBake.w;
        uint q = uint(p + 0.5);
        uint qb = (uint(aBakeB + 0.5) >> uint(6 * min(fi, 3))) & 63u;
        // vBk: across height (m), across distance (m, 999 open), lamp place 0..1, lamp strength 0..1
        vBk = vec4(float(q & 63u) * 2.0, (q >> 6u & 31u) == 31u ? 999.0 : float(q >> 6u & 31u) * 2.0, float(q >> 11u & 63u) / 63.0, float(q >> 17u & 15u) / 15.0);
        // vBk2: lamp height (m), corners (left + 2 right), ground (0..3), lamp colour (0..2)
        vBk2 = vec4(2.0 + 2.0 * float(q >> 21u & 7u), float(qb & 3u), float(qb >> 2u & 3u), float(qb >> 4u & 3u));
        if (fi > 3) { vBk = vec4(0.0, 999.0, 0.5, 0.0); vBk2 = vec4(4.0, 0.0, 0.0, 0.0); }
    }`;
// Fragment. nhBake(x, y, W, H, albedo, style, front) -> vec4(occlusion multiplier, light given off rgb)
export const BAKE_GLSL = /* glsl */`
    uniform float uBkOn; uniform vec3 uBkSun; uniform float uBkNight; uniform vec4 uBkStyle[${FAC_LAYERS}]; uniform vec3 uBkGround[4];
    flat varying vec4 vBk; flat varying vec4 vBk2;
    vec4 nhBake(float x, float y, float W, float H, vec3 alb, int style, bool front, float seed) {
        if (uBkOn < 0.5) return vec4(1.0, 0.0, 0.0, 0.0);
        // sky seen from this point of the wall: the building across hides the part of the sky below its top
        float rise = max(vBk.x - y, 0.0);
        float sky = 1.0 - 0.85 * atan(rise / max(vBk.y, 1.0)) * 0.63662;
        // the ground line, a little shade under the roof's edge, inside corners
        float ao = sky * mix(0.55, 1.0, smoothstep(0.0, 2.2, y)) * mix(0.75, 1.0, smoothstep(0.0, 1.2, H - y));
        float cx = 99.0;
        if (mod(vBk2.y, 2.0) > 0.5) cx = x;
        if (vBk2.y > 1.5) cx = min(cx, W - x);
        ao *= mix(0.4, 1.0, smoothstep(0.0, 2.4, cx));
        // the sun off the ground in front, onto the lower floors (less in a deep canyon, where the street is in shade)
        vec3 gc = uBkGround[int(vBk2.z + 0.5)];
        vec3 em = alb * gc * uBkSun * exp(-y * 0.12) * mix(0.45, 1.0, sky) * 0.75;
        if (uBkNight > 0.01) {
            // the nearest street lamp's pool on the wall
            if (vBk.w > 0.0) {
                vec3 lc = vBk2.w < 0.5 ? vec3(1.0, 0.6, 0.28) : vBk2.w < 1.5 ? vec3(0.86, 0.92, 1.0) : vec3(1.0, 0.84, 0.62);
                vec2 d = vec2((x - vBk.z * W) / 7.0, (y - vBk2.x + 1.5) / 5.5);
                em += alb * lc * vBk.w * exp(-dot(d, d)) * uBkNight * 3.2;
            }
            // the building's own glow round its foot, by type
            vec4 st = uBkStyle[style];
            int k = int(st.w + 0.5);
            float g = 0.0;
            if (k == 1) g = smoothstep(5.0, 3.6, y) * 0.55;                                              // lobby
            else if (k == 2) g = exp(-y * 0.28) * (0.5 + 0.5 * step(0.5, fract(x / 4.0 + seed * 3.0))) * 0.75;   // uplights between bays
            else if (k == 3 && front) { vec2 dd = vec2((x - W * 0.5) / 1.6, (y - 2.4) / 1.4); g = exp(-dot(dd, dd)) * 1.1; }   // porch light
            else if (k == 4 && front) { vec2 dd = vec2((x - W * 0.5) / 3.0, (y - 4.0) / 2.6); g = exp(-dot(dd, dd)) * 0.9; }   // wall lamp
            vec3 sc = st.rgb;
            if (k == 2) sc = mix(sc, vec3(0.45, 0.8, 1.0), step(0.5, fract(seed * 7.13)));
            em += alb * sc * g * uBkNight * mix(0.55, 1.0, step(0.25, fract(seed * 3.7)));
        }
        return vec4(ao, em);
    }`;
export function bakeUniforms() { return { uBkOn: BAKE.uBkOn, uBkSun: BAKE.uBkSun, uBkNight: BAKE.uBkNight, uBkStyle: BAKE.uBkStyle, uBkGround: BAKE.uBkGround }; }

// Every frame (render/nightlights.js): the sun's light for the bounce, the night for the lamps.
export function updateBake(sun, night) {
    const s = BAKE.uBkSun.value;
    if (sun && sun.visible !== false) {
        // the directional light is the sun by day and the moon by night: by night the bounce is nothing
        const k = Math.max(0, 1 - night * 1.6) * Math.min(1, sun.intensity / 3) * Math.max(0, Math.min(1, (sun.position.y - (sun.target ? sun.target.position.y : 0)) / Math.max(1, sun.position.length()) * 3));
        s.set(sun.color.r * k, sun.color.g * k, sun.color.b * k);
    } else s.set(0, 0, 0);
    BAKE.uBkNight.value = Math.max(0, Math.min(1, (night - 0.15) / 0.6));
}

// A building's own shell taken out of the field (world/interiors): the same numbers on a one-instance geometry.
export function bakeShell(geo, b) {
    const a = new Float32Array(4), c = new Float32Array(1);
    BAKE_EXTRA[0].fill(b, a, 0); BAKE_EXTRA[1].fill(b, c, 0);
    geo.setAttribute('aBake', new THREE.InstancedBufferAttribute(a, 4));
    geo.setAttribute('aBakeB', new THREE.InstancedBufferAttribute(c, 1));
}

// (tests: web/test/baked_light.mjs switches the bake off and on and reads the numbers)
if (typeof window !== 'undefined') window.__NH_BAKE = { BAKE, BAKE_STATS };
