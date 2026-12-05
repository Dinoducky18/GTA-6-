// (round 23) A city's airport, the static part: what stands and what is solid. Called once as a landmark builder
// (the city's module has a landmark hook with build: 'airport'; its world/cities/<id>/index.js lists
// `airport: buildAirport`). Everything is built with the shared primitives of world/lots.js (G), so it is drawn in the
// same instanced batches with no new material: the terminals and concourses, hangars, cargo sheds and parking decks
// from the map's own footprints, the control tower, the runway edge lights and windsocks, parked police cars, and the
// solid parts of what ./runtime.js draws (the fence, the parked airliners, the landmark). The runways, taxiways,
// aprons, markings, the fence's wire and every aircraft are drawn by ./runtime.js.
// The layout (./layout.js) is kept in the static content (content.airports) for the running airport.
import { FIELDS } from '../airfield.js';
import { airportLayout } from './layout.js';
import { FAC } from '../../styles.js';
import { NO_TREES } from '../../plan.js';

// sizes of the parked airliners by stand size: length, span, fuselage width (shared with runtime.js)
export const LINER = [{ len: 38, span: 35, fus: 4.0, h: 12 }, { len: 46, span: 38, fus: 4.2, h: 13 }, { len: 64, span: 60, fus: 6.0, h: 18.5 }];

export function buildAirport(ctx) {
    const { G } = ctx, C = G.C;
    const F = FIELDS[0]; if (!F) return;
    const L = airportLayout(F, G.plan);
    (C.airports || (C.airports = [])).push(L);
    const H = G.H;
    const lowest = (b) => { const c = Math.cos(b[4]), s = Math.sin(b[4]); let m = 1e9; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) m = Math.min(m, H(b[0] + u * b[2] / 2 * c + v * b[3] / 2 * s, b[1] - u * b[2] / 2 * s + v * b[3] / 2 * c)); return m; };
    // a footprint box of the map as a building: facade box turned to the footprint, a solid collider, a roof slab
    const building = (b, h, style, roof, tint) => {
        const g = lowest(b);
        const bx = G.box(b[0], b[1], b[2], b[3], g, h, style, 0, { collide: false, tint });
        bx.rot = b[4];
        C.cols.push({ t: 'obb', x: b[0], z: b[1], hx: b[2] / 2, hz: b[3] / 2, a: -b[4], y0: g - 3, y1: g + h });
        if (roof) G.plain(b[0], g + h, b[1], b[2] + 0.6, 0.7, b[3] + 0.6, roof, { rot: b[4], asIs: true });
        // (no tree of the lots round the fence grows into it)
        const ex = (Math.abs(Math.cos(b[4])) * b[2] + Math.abs(Math.sin(b[4])) * b[3]) / 2 + 3, ez = (Math.abs(Math.sin(b[4])) * b[2] + Math.abs(Math.cos(b[4])) * b[3]) / 2 + 3;
        NO_TREES.push({ x0: b[0] - ex, x1: b[0] + ex, z0: b[1] - ez, z1: b[1] + ez });
        return g;
    };
    // ---- the terminals and concourses: glass, a pale roof; the long thin ones (concourses) lower
    for (const t of L.terminals) for (const b of t.b) {
        const thin = Math.min(b[2], b[3]) < 46;
        const h = thin ? 13 : Math.max(16, Math.min(t.h, 28));
        const g = building(b, h, Math.max(b[2], b[3]) > 120 ? FAC.GLASS_TEAL : FAC.MODERN, 0xe4e6e8, 1.0);
        // jet bridges and a canopy are left to the stands; the name over the biggest terminal's kerb is put below
        void g;
    }
    for (const t of L.hangars) for (const b of t.b) building(b, Math.max(14, Math.min(t.h, 26)), FAC.HANGAR, 0x8e979e, 0.95);
    for (const t of L.garages) for (const b of t.b) building(b, Math.max(10, Math.min(t.h, 22)), FAC.CONCRETE, 0x9a9a96, 1.0);
    for (const t of L.sheds) for (const b of t.b) building(b, Math.max(8, Math.min(t.h, 15)), FAC.METAL_SHED, 0xa8acb0, 0.9);
    // ---- the control tower: a shaft, the cab of dark glass with its roof and mast, a beacon
    {
        const T = L.tower, g = H(T.x, T.z), h = T.h;
        G.cyl(T.x, g, T.z, 4.2, h, 0xe6e6e2, { kind: 5 });
        G.cyl(T.x, g + h * 0.55, T.z, 5.4, 2.2, 0xd8d8d4, { collide: false, kind: 1 });
        G.cyl(T.x, g + h, T.z, 7.4, 2.4, 0xd0d2d4, { collide: false, kind: 1 });
        G.cyl(T.x, g + h + 2.4, T.z, 7.8, 6.2, 0x203848, { collide: false, kind: 1 });
        G.cyl(T.x, g + h + 8.6, T.z, 8.6, 1.0, 0xe8e8e6, { collide: false, kind: 1 });
        G.cyl(T.x, g + h + 9.6, T.z, 0.2, 9, 0xd0d0d0, { collide: false, kind: 3 });
        C.lights.push({ x: T.x, y: g + h + 19, z: T.z, kind: 'beacon' });
        C.landmarks.atcCity = { x: T.x, z: T.z, y: g, h: h + 9 };
    }
    // ---- the runways' edge lights (every 60 m, a glow every 120 m) and a windsock beside each end
    for (const r of L.runways) {
        const sx = -r.dz, sz = r.dx;
        for (let t = 0; t <= r.len; t += 60) for (const s of [-1, 1]) {
            const x = r.ax + r.dx * t + sx * s * (r.w / 2 + 1.5), z = r.az + r.dz * t + sz * s * (r.w / 2 + 1.5);
            G.prop(G.PROP.RLIGHT, x, z, 0);
            if (t % 120 === 0) C.lights.push({ x, y: H(x, z) + 0.6, z, kind: 'lamp', gy: H(x, z), small: true });
        }
        for (const e of [0, 1]) {
            const t = e ? r.len - 220 : 220, x = r.ax + r.dx * t + sx * (r.w / 2 + 70), z = r.az + r.dz * t + sz * (r.w / 2 + 70);
            if (!L.inAnyBox(x, z, 10)) G.prop(G.PROP.WINDSOCK, x, z, 0.4);
        }
    }
    // ---- the parked airliners' solid parts (drawn by runtime.js): the fuselage and the wings
    for (const s of L.stands) {
        const S = LINER[s.size], g = H(s.x, s.z);
        C.cols.push({ t: 'obb', x: s.x, z: s.z, hx: S.fus / 2, hz: S.len / 2, a: -s.yaw, y0: g + 0.8, y1: g + S.fus + 1.2 });
        const wx = s.x - Math.sin(s.yaw) * S.len * 0.04, wz = s.z - Math.cos(s.yaw) * S.len * 0.04;
        C.cols.push({ t: 'obb', x: wx, z: wz, hx: S.span / 2, hz: S.len * 0.09, a: -s.yaw, y0: g + 2.4, y1: g + 3.3 });
    }
    // ---- the fence's solid line (its wire and posts: runtime.js), open at the gates
    {
        const P = F.fence, gates = L.gates;
        const open = (x, z) => { for (const q of gates) { const r = q.r || q.w / 2 + 4; if ((q.x - x) ** 2 + (q.z - z) ** 2 < r * r) return true; } return false; };
        for (let i = 0; i < P.length; i++) {
            const a = P[i], b = P[(i + 1) % P.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.5) continue;
            const n = Math.ceil(len / 24);
            for (let k = 0; k < n; k++) {
                const t0 = k / n, t1 = (k + 1) / n, mx = a[0] + (b[0] - a[0]) * (t0 + t1) / 2, mz = a[1] + (b[1] - a[1]) * (t0 + t1) / 2;
                if (open(mx, mz)) continue;
                const g = H(mx, mz);
                C.cols.push({ t: 'obb', x: mx, z: mz, hx: len / n / 2, hz: 0.12, a: Math.atan2(b[1] - a[1], b[0] - a[0]), y0: g - 0.5, y1: g + 2.6 });
            }
        }
    }
    // ---- the airport police: two cars at each of their places
    for (const p of L.police) {
        for (let k = 0; k < 2; k++) G.parkedCar(p.x + Math.cos(p.yaw) * k * 6, p.z - Math.sin(p.yaw) * k * 6, p.yaw, 'police');
    }
    // ---- the landmark in the middle of a ring of terminals (the city's module says so): its foot is solid
    if (F.def.hubLandmark) {
        const hb = hubSpot(L); L.hubSpot = hb;
        if (hb) { const g = H(hb.x, hb.z); for (const s of [-1, 1]) for (const q of [-1, 1]) C.cols.push({ t: 'circle', x: hb.x + s * 24, z: hb.z + q * 24, r: 2.4, y0: g, y1: g + 30 }); C.cols.push({ t: 'circle', x: hb.x, z: hb.z, r: 9, y0: g, y1: g + 6 }); }
    }
    // the name over the biggest terminal's kerb
    if (L.kerb && L.sign) {
        const k = L.kerb, x = k.x + Math.sin(k.yaw) * 5, z = k.z + Math.cos(k.yaw) * 5;
        void x; void z;
    }
    C.landmarks.airportCity = { x: L.kerb.x, z: L.kerb.z, y: H(L.kerb.x, L.kerb.z), name: L.name };
}

// The landmark's place: the hub, moved to the nearest spot 40 m clear of every building and road of the airport
export function hubSpot(L) {
    const ok = (x, z) => !L.inAnyBox(x, z, 34) && !L.onRunway(x, z, 120) && !L.roads.some((r) => { for (let i = 0; i + 1 < r.p.length; i++) { const a = r.p[i], b = r.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; let t = l2 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t)); if (Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < r.w / 2 + 30) return true; } return false; });
    for (let rad = 0; rad < 600; rad += 12) for (let k = 0; k < Math.max(1, Math.round(rad / 6)); k++) {
        const a = k / Math.max(1, Math.round(rad / 6)) * Math.PI * 2, x = L.hub.x + Math.cos(a) * rad, z = L.hub.z + Math.sin(a) * rad;
        if (ok(x, z)) return { x, z };
    }
    return null;
}
