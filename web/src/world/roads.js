// Everything flat that people made on the ground, as one mesh with one material: road
// strips with their markings, junction squares, zebra crossings and stop lines,
// pavements with kerbs, the runway and aprons, the pier's deck. Each vertex says which
// layer of the road texture array it shows.

import * as THREE from 'three';
import { ROAD_BY_ID, ROAD, RUNWAY } from './plan.js';
import { RL, RL_LEN } from './textures.js';

export class GroundBuilder {
    constructor() {
        this.pos = []; this.nor = []; this.uv = []; this.lay = [];
    }
    vert(x, y, z, u, v, layer, nx = 0, ny = 1, nz = 0) {
        this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v); this.lay.push(layer);
    }
    // quad from four corners (counter-clockwise seen from above: p0 p1 p2 p3)
    quad(p, uvs, layer, n = [0, 1, 0]) {
        const order = [0, 1, 2, 0, 2, 3];
        for (const k of order) this.vert(p[k][0], p[k][1], p[k][2], uvs[k][0], uvs[k][1], layer, n[0], n[1], n[2]);
    }
    geometry() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        g.setAttribute('aLayer', new THREE.Float32BufferAttribute(this.lay, 1));
        g.computeBoundingSphere();
        return g;
    }
}

const KERB = 0.15;

export function buildGround(plan, content) {
    const gb = new GroundBuilder();
    const nodes = plan.nodes;
    // ------------------------------------------------ road strips
    for (const e of plan.edges) {
        const A = nodes[e.a], B = nodes[e.b];
        const cls = ROAD_BY_ID[e.cls];
        const layer = [RL.AVENUE, RL.STREET, RL.LANE, RL.RURAL][e.cls];
        const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
        const rx = -dz, rz = dx;     // right of a->b
        const s0 = A.junction ? (e.ew ? A.hx : A.hz) : 0;
        const s1 = e.len - (B.junction ? (e.ew ? B.hx : B.hz) : 0);
        const hw = cls.width / 2;
        // flat streets need one quad; sloping ones are followed every 9 m
        const rise = Math.abs(B.y - A.y);
        const segs = rise < 0.25 ? 1 : Math.max(2, Math.ceil((s1 - s0) / 9));
        // the road runs left (u=0) to right (u=1) of the travel direction a->b
        for (let k = 0; k < segs; k++) {
            const sa = s0 + (s1 - s0) * (k / segs), sb = s0 + (s1 - s0) * ((k + 1) / segs);
            const ya = plan.edgeHeight(e, sa / e.len) + 0.03, yb = plan.edgeHeight(e, sb / e.len) + 0.03;
            const ax = A.x + dx * sa, az = A.z + dz * sa, bx = A.x + dx * sb, bz = A.z + dz * sb;
            const va = sa / RL_LEN[layer], vb = sb / RL_LEN[layer];
            const L = [ax - rx * hw, ya, az - rz * hw], R = [ax + rx * hw, ya, az + rz * hw];
            const L2 = [bx - rx * hw, yb, bz - rz * hw], R2 = [bx + rx * hw, yb, bz + rz * hw];
            // winding: counter-clockwise from above
            gb.quad(orderCCW([L, R, R2, L2]), orderUV([L, R, R2, L2], [[0, va], [1, va], [1, vb], [0, vb]]), layer);
            // pavements and kerbs
            if (cls.walk > 0) {
                for (const side of [-1, 1]) {
                    const o0 = hw, o1 = hw + cls.walk;
                    const p = (s, o, y) => [A.x + dx * s + rx * o * side, y, A.z + dz * s + rz * o * side];
                    const t0 = p(sa, o0, ya + KERB), t1 = p(sa, o1, ya + KERB), t2 = p(sb, o1, yb + KERB), t3 = p(sb, o0, yb + KERB);
                    const wuv = (q) => [q[0] / RL_LEN[RL.WALK], q[2] / RL_LEN[RL.WALK]];
                    const top = orderCCW([t0, t1, t2, t3]);
                    gb.quad(top, top.map(wuv), RL.WALK);
                    // kerb face towards the road
                    const k0 = p(sa, o0, ya - 0.05), k1 = p(sb, o0, yb - 0.05);
                    const fn = [-rx * side, 0, -rz * side];
                    const face = [k0, k1, t3, t0];
                    const fuv = [[sa / 4, 0], [sb / 4, 0], [sb / 4, 0.25], [sa / 4, 0.25]];
                    gb.quad(faceOrder(face, fn), faceOrder(fuv, fn, face), RL.KERB, fn);
                }
            }
        }
    }
    // ------------------------------------------------ junctions
    const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (const n of nodes) {
        if (!n.junction) continue;
        const y = n.y - 0.06 + 0.09;
        const hx = Math.max(n.hx, 0.01), hz = Math.max(n.hz, 0.01);
        if (n.hx > 0.5 && n.hz > 0.5) {
            const P = [[n.x - hx, y, n.z - hz], [n.x + hx, y, n.z - hz], [n.x + hx, y, n.z + hz], [n.x - hx, y, n.z + hz]];
            const L = RL_LEN[RL.ASPHALT];
            const q = orderCCW(P);
            gb.quad(q, q.map((p) => [p[0] / L, p[2] / L]), RL.ASPHALT);
        }
        // pavements round the junction: corner squares and edges where no road comes in
        let walk = 0;
        for (const ei of n.edges) walk = Math.max(walk, ROAD_BY_ID[plan.edges[ei].cls].walk);
        if (walk > 0 && n.hx > 0.5 && n.hz > 0.5) {
            const yt = y + KERB - 0.03;
            const wl = RL_LEN[RL.WALK];
            const sq = (x0, z0, x1, z1) => {
                const q = orderCCW([[x0, yt, z0], [x1, yt, z0], [x1, yt, z1], [x0, yt, z1]]);
                gb.quad(q, q.map((p) => [p[0] / wl, p[2] / wl]), RL.WALK);
            };
            for (const sxs of [-1, 1]) for (const szs of [-1, 1]) {
                const x0 = n.x + sxs * hx, x1 = n.x + sxs * (hx + walk), z0 = n.z + szs * hz, z1 = n.z + szs * (hz + walk);
                sq(x0, z0, x1, z1);
                kerbFace(gb, [x0, z0], [x1, z0], y, yt, [0, 0, -szs]);
                kerbFace(gb, [x0, z0], [x0, z1], y, yt, [-sxs, 0, 0]);
            }
            for (let k = 0; k < 4; k++) {
                if (n.arms[k] >= 0) continue;
                const [ax, az] = DIRS[k];
                if (ax === 0) { const z0 = n.z + az * hz, z1 = n.z + az * (hz + walk); sq(n.x - hx, z0, n.x + hx, z1); kerbFace(gb, [n.x - hx, z0], [n.x + hx, z0], y, yt, [0, 0, -az]); }
                else { const x0 = n.x + ax * hx, x1 = n.x + ax * (hx + walk); sq(x0, n.z - hz, x1, n.z + hz); kerbFace(gb, [x0, n.z - hz], [x0, n.z + hz], y, yt, [-ax, 0, 0]); }
            }
        }
        // zebra crossings and stop lines at signalled and urban junctions
        if (n.signal || (n.edges.length >= 3 && walk >= 2)) {
            for (let k = 0; k < 4; k++) {
                const ei = n.arms[k]; if (ei < 0) continue;
                const e = plan.edges[ei], cls = ROAD_BY_ID[e.cls];
                const [ax, az] = DIRS[k];
                const along0 = (k % 2 === 0 ? n.hz : n.hx);
                const hw = cls.width / 2;
                const rx = -az, rz = ax;   // perpendicular
                const yc = plan.roadHeightOnEdge(e, n.x + ax * (along0 + 2), n.z + az * (along0 + 2)) + 0.045;
                const P = (a, o) => [n.x + ax * a + rx * o, yc, n.z + az * a + rz * o];
                const zebra = [P(along0 + 0.3, -hw), P(along0 + 0.3, hw), P(along0 + 3.3, hw), P(along0 + 3.3, -hw)];
                const stripes = Math.round(cls.width / 1.2) / 8;
                gb.quad(orderCCW(zebra), orderUV(zebra, [[0, 0.07], [stripes, 0.07], [stripes, 0.72], [0, 0.72]]), RL.CROSS);
                if (n.signal || cls !== ROAD.LANE) {
                    // stop line on the arriving half: cars arriving travel -dir; their right is (az, -ax)
                    const mx = -ax, mz = -az, ox = -mz, oz = mx;
                    const sign = (ox * rx + oz * rz) > 0 ? 1 : -1;
                    const sl = [P(along0 + 3.8, 0), P(along0 + 3.8, sign * hw), P(along0 + 4.25, sign * hw), P(along0 + 4.25, 0)];
                    gb.quad(orderCCW(sl), orderUV(sl, [[0, 0.83], [1, 0.83], [1, 0.88], [0, 0.88]]), RL.CROSS);
                }
            }
        }
    }
    // ------------------------------------------------ runway, taxiway, apron
    {
        const r = RUNWAY, y = content.landmarks.runway.y + 0.05;
        const L = RL_LEN[RL.RUNWAY];
        const P = [[r.x0, y, r.z - r.w / 2], [r.x1, y, r.z - r.w / 2], [r.x1, y, r.z + r.w / 2], [r.x0, y, r.z + r.w / 2]];
        // u across (z), v along (x)
        gb.quad(orderCCW(P), orderUV(P, [[0, r.x0 / L], [0, r.x1 / L], [1, r.x1 / L], [1, r.x0 / L]]), RL.RUNWAY);
        const ty = y - 0.01;
        const T = [[r.x0 + 60, ty, r.z - 68], [r.x1 - 60, ty, r.z - 68], [r.x1 - 60, ty, r.z - 50], [r.x0 + 60, ty, r.z - 50]];
        const al = RL_LEN[RL.ASPHALT];
        gb.quad(orderCCW(T), T.map((p) => [p[0] / al, p[2] / al]), RL.ASPHALT);
        for (const xx of [r.x0 + 80, r.x0 + 400, r.x1 - 80]) {
            const C = [[xx - 9, ty, r.z - 50], [xx + 9, ty, r.z - 50], [xx + 9, ty, r.z - r.w / 2], [xx - 9, ty, r.z - r.w / 2]];
            gb.quad(orderCCW(C), C.map((p) => [p[0] / al, p[2] / al]), RL.ASPHALT);
        }
        const A = [[r.x0 + 100, ty, r.z - 110], [r.x0 + 520, ty, r.z - 110], [r.x0 + 520, ty, r.z - 68], [r.x0 + 100, ty, r.z - 68]];
        const pl = RL_LEN[RL.PARKING];
        gb.quad(orderCCW(A), A.map((p) => [p[0] / pl, p[2] / pl]), RL.PARKING);
        // a road from the apron to the nearest street
        const nr = plan.nearestRoad(r.x0 + 300, r.z - 115, 600);
        if (nr) {
            const x0 = r.x0 + 296, x1 = r.x0 + 304;
            const zs = r.z - 110, ze = nr.z;
            const zA = Math.min(zs, ze), zB = Math.max(zs, ze);
            const segs = Math.max(1, Math.ceil((zB - zA) / 4));
            for (let k = 0; k < segs; k++) {
                const za = zA + (zB - zA) * k / segs, zb = zA + (zB - zA) * (k + 1) / segs;
                const ya = plan.heightAt(300 + r.x0, za) + 0.06, yb = plan.heightAt(300 + r.x0, zb) + 0.06;
                const Q = [[x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb]];
                gb.quad(orderCCW(Q), Q.map((p) => [p[0] / al, p[2] / al]), RL.ASPHALT);
            }
            content.landmarks.airportRoad = { x: r.x0 + 300, z0: zA, z1: zB };
        }
    }
    // ------------------------------------------------ the pier deck
    if (content.landmarks.pier) {
        const p = content.landmarks.pier;
        const y = p.y;
        const P = [[p.x - p.w / 2, y, p.z0], [p.x + p.w / 2, y, p.z0], [p.x + p.w / 2, y, p.z1], [p.x - p.w / 2, y, p.z1]];
        const L = RL_LEN[RL.DECK];
        gb.quad(orderCCW(P), orderUV(P, [[0, p.z0 / L], [p.w / L, p.z0 / L], [p.w / L, p.z1 / L], [0, p.z1 / L]]), RL.DECK);
        // a ramp up from the beach
        const rz0 = p.z0 - 22;
        const yb = Math.max(0.5, plan.heightAt(p.x, rz0)) + 0.05;
        const R = [[p.x - p.w / 2, yb, rz0], [p.x + p.w / 2, yb, rz0], [p.x + p.w / 2, y, p.z0], [p.x - p.w / 2, y, p.z0]];
        gb.quad(orderCCW(R), orderUV(R, [[0, rz0 / L], [p.w / L, rz0 / L], [p.w / L, p.z0 / L], [0, p.z0 / L]]), RL.DECK, [0, 0.98, -0.18]);
        p.rampZ0 = rz0; p.rampY0 = yb;
    }
    return gb.geometry();
}

function kerbFace(gb, a, b, y0, y1, n) {
    const face = [[a[0], y0 - 0.05, a[1]], [b[0], y0 - 0.05, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]];
    gb.quad(faceOrder(face, n), faceOrder([[0, 0], [1, 0], [1, 0.25], [0, 0.25]], n, face), RL.KERB, n);
}

// Reorder a horizontal quad so that it winds counter-clockwise seen from above (+y),
// which is front-facing for three.js.
function isCCW(p) {
    // signed area in x-z with z pointing towards the viewer's down: use (x, -z)
    let a = 0;
    for (let i = 0; i < 4; i++) { const q = p[i], r = p[(i + 1) % 4]; a += q[0] * (-r[2]) - r[0] * (-q[2]); }
    return a > 0;
}
function orderCCW(p) { return isCCW(p) ? p : [p[0], p[3], p[2], p[1]]; }
function orderUV(p, uv) { return isCCW(p) ? uv : [uv[0], uv[3], uv[2], uv[1]]; }
// Vertical quads: make the winding face along n.
function faceFront(face, n) {
    const ax = face[1][0] - face[0][0], ay = face[1][1] - face[0][1], az = face[1][2] - face[0][2];
    const bx = face[2][0] - face[0][0], by = face[2][1] - face[0][1], bz = face[2][2] - face[0][2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    return cx * n[0] + cy * n[1] + cz * n[2] > 0;
}
function faceOrder(arr, n, faceRef) {
    const f = faceRef || arr;
    return faceFront(f, n) ? arr : [arr[0], arr[3], arr[2], arr[1]];
}

export function groundMaterial(roadTex) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    mat.userData.uWet = { value: 0 };
    mat.userData.uDetail = { value: null };
    mat.onBeforeCompile = (sh) => {
        sh.uniforms.uRoad = { value: roadTex };
        sh.uniforms.uWet = mat.userData.uWet;
        sh.uniforms.uDetail = mat.userData.uDetail;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aLayer;\nvarying float vLayer;\nvarying vec2 vRUv;\nvarying vec3 vWP2;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = aLayer;\nvRUv = uv;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform highp sampler2DArray uRoad; uniform float uWet; uniform sampler2D uDetail;
                varying float vLayer; varying vec2 vRUv; varying vec3 vWP2;
                float puddle;`)
            .replace('#include <map_fragment>', `
                vec4 rt = texture(uRoad, vec3(vRUv, floor(vLayer + 0.5)));
                float pn = texture2D(uDetail, vWP2.xz / 19.0).g;
                puddle = smoothstep(0.6, 0.68, pn) * uWet * step(vLayer, 4.5);
                vec3 rc = rt.rgb * (1.0 - 0.32 * uWet);
                rc = mix(rc, rc * 0.45, puddle);
                diffuseColor.rgb *= rc;`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.92, 0.42, uWet), 0.04, puddle);')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;');
    };
    return mat;
}
