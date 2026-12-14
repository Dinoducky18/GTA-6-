// What stands on a chunk of the Miami quarter, built from the map data with world/lots.js's
// own primitives (so it streams with the chunks and draws in the same instanced fields):
//   - every building as a facade box round its footprint (turned to the footprint: the
//     record's `rot`), its style chosen by rule from what it is (a house, flats, offices, a
//     hotel, a warehouse, a garage, a church), how tall it is and the kind of district
//     (glass towers in Downtown and Brickell, Art Deco in South Beach, stucco houses in
//     Little Havana, sheds at the port), shop fronts where shops are, a gable roof on some
//     houses, a little clutter on flat roofs
//   - the names of the shops, restaurants, bars and hotels of the map over their doors,
//     as lettering (no logos): ch.msigns, drawn by world/miami/signs.js
//   - green street-name signs at the corners of the junctions with lights: ch.msigns too
//   - palms in the parks and along the beach, the map's own trees, the port's cranes and
//     container stacks
// Building records keep the game's format ({ id, lot, x, z, w, d, y0, h, bury, style,
// flags, seed, tint }, with `rot`, the turn about the vertical as three.js's yaw, and
// `name`); ids are 0x6000000 plus the box's number in the data, the same every time.

import { FAC } from '../styles.js';
import { DISTRICTS } from '../plan.js';
import { LC } from './region.js';
import { MIAMI_D0, MIAMI_DISTRICTS, signAspect } from './consts.js';
import { CITYMAP, CITY_DEF } from '../../data/cities/index.js';
import { CITY_WORLD } from '../cities/index.js';
import { toGame } from './consts.js';
const SIGNS_DRY = CITYMAP && CITY_DEF.kerbsDry === true;

// (round 21, a city's own hooks, all optional: world/cities/<id>/index.js)
//   style(kind, dkind, dname, h, area, r, FAC)  the facade of a building of the map, or undefined for the shared rule below
//   chunk({ G, M, ch, offRoad, hsh })           after a chunk of the map is built: the city's own trees and street furniture
// and data/cities/<id>.js landmarks[].clear: the map's own buildings within that many metres of a landmark are left out
function skipOf(M) {
    if (M.skipBox !== undefined) return M.skipBox;
    M.skipBox = null;
    const L = CITYMAP ? (CITY_DEF.landmarks || []).filter((l) => l.clear > 0) : [];
    if (!L.length) return null;
    const B = M.data.bld, pts = L.map((l) => { const [x, z] = toGame(l.lat, l.lon); return [x - M.x0, z - M.z0, l.clear]; });
    const sk = M.skipBox = new Uint8Array(B.n);
    for (let i = 0; i < B.n; i++) for (const [x, z, r] of pts) { const dx = B.x[i] - x, dz = B.z[i] - z; if (dx * dx + dz * dz < r * r) { sk[i] = 1; break; } }
    return sk;
}
const cityStyle = CITYMAP && CITY_WORLD.style ? (kind, dkind, dname, h, area, r) => CITY_WORLD.style(kind, dkind, dname, h, area, r, FAC) ?? styleOf(kind, dkind, dname, h, area, r) : null;

export const MIAMI_ID0 = 0x6000000;
const KIND = { GENERIC: 0, HOUSE: 1, FLATS: 2, SHOPS: 3, OFFICE: 4, HOTEL: 5, SHED: 6, CIVIC: 7, GARAGE: 8, CHURCH: 9 };
// a building's own numbers, from its index (never the chunk's random stream)
const hsh = (i, k) => { let h = (Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const SHOP_KINDS = /^(shop:|restaurant|cafe|bar|pub|fast_food|bank|pharmacy|ice_cream|nightclub|cinema|theatre|casino|car_rental|bureau_de_change|biergarten|food_court|music_venue)/;
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DNAME = (d) => (d >= MIAMI_D0 && d < MIAMI_D0 + MIAMI_DISTRICTS.length ? MIAMI_DISTRICTS[d - MIAMI_D0].name : '');

export function styleOf(kind, dkind, dname, h, area, r) {
    if (kind === KIND.GARAGE) return FAC.CONCRETE;
    if (kind === KIND.SHED) return h > 14 ? FAC.FACTORY : r < 0.55 ? FAC.METAL_SHED : FAC.CONCRETE;
    if (kind === KIND.CHURCH) return r < 0.6 ? FAC.STUCCO : FAC.BRICK_BROWN;
    if (dkind === 'port') return h > 16 ? (r < 0.5 ? FAC.MODERN : FAC.CONCRETE) : FAC.METAL_SHED;
    if (dkind === 'deco') {
        // Ocean Drive and Collins: low pastel Art Deco; the newer towers behind
        if (h <= 20) return FAC.DECO;
        return kind === KIND.HOTEL ? FAC.HOTEL : r < 0.5 ? FAC.MODERN : r < 0.8 ? FAC.GLASS_TEAL : FAC.HOTEL;
    }
    if (dkind === 'towers' || dkind === 'midtown') {
        if (h > 34) return [FAC.GLASS_BLUE, FAC.GLASS_TEAL, FAC.DARK_GOLD, FAC.MODERN, FAC.GLASS_BLUE, FAC.GLASS_TEAL][Math.floor(r * 6)];
        if (h > 14) return kind === KIND.HOTEL ? FAC.HOTEL : [FAC.MODERN, FAC.OFFICE, FAC.CONCRETE, FAC.MODERN, FAC.STUCCO][Math.floor(r * 5)];
        if (dname === 'Wynwood' && area > 400) return r < 0.6 ? FAC.FACTORY : FAC.BRICK_RED;
        return [FAC.STUCCO, FAC.MODERN, FAC.BRICK_RED, FAC.STUCCO][Math.floor(r * 4)];
    }
    if (dkind === 'marina') return h > 14 ? (r < 0.5 ? FAC.MODERN : FAC.HOTEL) : r < 0.55 ? FAC.STUCCO : r < 0.85 ? FAC.MODERN : FAC.HOUSE;
    if (dkind === 'civic') return h > 14 ? FAC.MODERN : FAC.STUCCO;
    // Little Havana, Overtown, Allapattah, Shenandoah, The Roads: stucco houses and walk-ups
    if (kind === KIND.HOUSE || (h < 8 && area < 320)) return r < 0.62 ? FAC.STUCCO : r < 0.85 ? FAC.HOUSE : FAC.RANCH;
    if (h > 30) return r < 0.5 ? FAC.MODERN : FAC.CONCRETE;
    if (kind === KIND.SHOPS) return r < 0.5 ? FAC.STRIP_MALL : FAC.STUCCO;
    return [FAC.STUCCO, FAC.STUCCO, FAC.BRICK_RED, FAC.CONCRETE, FAC.MODERN][Math.floor(r * 5)];
}

// The street name signs and shop names wanted round a junction or a building go into
// ch.msigns as { x, y, z, rot, w, h, text, look } (look: 0 shop lettering, 1 hotel name
// in big letters, 2 green street sign).
export function miamiChunk(G, M, ch, ctx) {
    const plan = G.plan, C = G.C, D = M.data, B = D.bld;
    const st = ch.mst || (ch.mst = { k: 0, phase: 0 });
    // (every step draws the same random numbers each time the chunk is built)
    G.rng.next = mulberry(Math.imul(ch.key + 7, 2654435761) ^ Math.imul(st.k + st.phase * 9973 + 1, 40503));
    if (!ch.msigns) ch.msigns = [];
    const H = G.H;
    const strs = D.strs;
    if (st.phase === 0) {
        // the named places of each building of this chunk (the first box of a building carries its POIs)
        if (!M.poiByBox) { M.poiByBox = new Map(); D.pois.forEach((p, i) => { if (p.box >= 0) (M.poiByBox.get(p.box) || M.poiByBox.set(p.box, []).get(p.box)).push(i); }); }
        const list = ch.miami.bld, end = Math.min(list.length, st.k + 40);
        for (; st.k < end; st.k++) building(list[st.k]);
        if (st.k >= list.length) { st.phase = 1; st.k = 0; }
        return false;
    }
    if (st.phase === 1) {
        // street signs at the lights, the map's trees and cranes, palms in the parks, containers at the port
        for (const n of ch.nodes) if (n.miami && n.signal) streetSigns(n);
        for (const fi of ch.miami.feats) {
            const f = D.feats[fi], x = M.x0 + f.x, z = M.z0 + f.z;
            if (f.t === 2) { if (!G.isOcc(x, z) && offRoad(x, z, 0.8)) G.tree(x, z, hsh(fi, 3) < 0.65 ? G.TREE.PALM : G.TREE.BROAD, 0.8 + 0.5 * hsh(fi, 4)); }
            else if (f.t === 1 && ctx.crane) {
                // a gantry crane on the quay: its boom out over the nearest water
                let best = null;
                for (let a = 0; a < 4; a++) { const o = [[0, -1], [1, 0], [0, 1], [-1, 0]][a]; for (let s = 10; s < 140; s += 10) if (H(x + o[0] * s, z + o[1] * s) < -0.5) { if (!best || s < best.s) best = { s, o }; break; } }
                if (best && H(x, z) > 0.5) ctx.crane(x, z, Math.max(1.5, H(x, z)), best.o);      // (round 22: none standing in the water)
            }
        }
        landUse();
        if (CITYMAP && CITY_WORLD.chunk) CITY_WORLD.chunk({ G, M, ch, offRoad, hsh });
        st.phase = 2;
        return true;
    }
    return true;

    function building(i) {
        const sk = skipOf(M); if (sk && sk[i]) return;
        const kindB = B.kind[i], kind = kindB & 15, first = !!(kindB & 16);
        // (round 22, the clean-up: the box as world/tidy.js fits it, clear of the roadways, the pavements and its larger
        // neighbours; null: left out, a landmark stands there or nothing worth keeping is left)
        const fit = G.tidy ? G.tidy.fit(i) : null; if (G.tidy && !fit) return;
        const x = fit ? fit.x : M.x0 + B.x[i], z = fit ? fit.z : M.z0 + B.z[i], w = fit ? fit.w : B.w[i], d = fit ? fit.d : B.d[i], rot = B.rot[i];
        let h = B.h[i];
        const c = Math.cos(rot), s = Math.sin(rot);
        // the ground: the lowest of the corners
        let g = H(x, z), gTop = g;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const gc = H(x + c * a * w / 2 - s * b * d / 2, z + s * a * w / 2 + c * b * d / 2); g = Math.min(g, gc); gTop = Math.max(gTop, gc); }
        if (g < 0.4) g = Math.max(g, 0.4);
        // (round 22: a building that the map has wholly over the water, a pier shed or a boathouse, stands on a pier of its own)
        if (G.tidy && gTop < 0.35) G.plain(x, -2.5, z, w + 2.4, 2.86, d + 2.4, 0x8d8a84, { rot: -rot, asIs: true });
        // (round 22: on a hillside the foot is at the low corner; a house whose roof would be under the ground at its high corner
        // is given the wall it has in life on the downhill side, so that a storey stands clear of the hill)
        if (G.tidy && gTop - g > h - 2.8) h = gTop - g + 2.8;
        const dId = plan.district(x, z), ds = dId === 255 ? null : DISTRICTS[dId];
        const dkind = ds ? ds.kind : 'old', dname = DNAME(dId);
        const r = hsh(i, 1);
        const style = (cityStyle || styleOf)(kind, dkind, dname, h, w * d, r);
        const pois = first ? M.poiByBox.get(i) : null;
        const shopNames = pois ? pois.filter((p) => SHOP_KINDS.test(D.pois[p].kind)) : null;
        const shop = h > 6.5 && (kind === KIND.SHOPS || (shopNames && shopNames.length > 0)) && style !== FAC.METAL_SHED;
        const bury = 2;
        const tint = style === FAC.DECO ? 0.92 + 0.16 * hsh(i, 5) : 0.84 + 0.22 * hsh(i, 5);
        const b = { id: MIAMI_ID0 + i, lot: -1, x, z, w, d, y0: g - bury, h: h + bury, bury, style, flags: shop ? 1 : 0, seed: hsh(i, 2), tint, rot: -rot };
        if (first && B.name[i]) b.name = strs[B.name[i]];
        // the shop in it, for the stores piece: its name as the map has it, its brand, and a lower-case
        // guess at the chain (reg.rec(id) is this record: a `chain` or `brand` opens that chain's counter)
        if (shopNames && shopNames.length) { const p = D.pois[shopNames[0]]; b.shopName = p.name; b.brand = p.chain || p.name; b.chain = (p.chain || p.name).toLowerCase(); b.shopKind = p.kind; }
        // the front: the side of the box nearest a street (faces as world/interiors/layout.js, in the box's own frame)
        const nr = plan.nearestRoad(x, z, 90);
        if (nr) {
            const lx = (nr.x - x) * c + (nr.z - z) * s, lz = -(nr.x - x) * s + (nr.z - z) * c;
            b._ff = Math.abs(lx) / (w / 2 + 0.5) > Math.abs(lz) / (d / 2 + 0.5) ? (lx > 0 ? 1 : 3) : (lz > 0 ? 2 : 0);
        }
        C.boxes.push(b);
        if (Math.abs(rot) < 0.01) C.cols.push({ t: 'box', x, z, hx: w / 2, hz: d / 2, y0: g - bury, y1: g + h });
        else C.cols.push({ t: 'obb', x, z, hx: w / 2, hz: d / 2, a: rot, y0: g - bury, y1: g + h });
        const ex = (Math.abs(c) * w + Math.abs(s) * d) / 2, ez = (Math.abs(s) * w + Math.abs(c) * d) / 2;
        G.mark(x - ex, z - ez, x + ex, z + ez, 2);
        // a pitched roof on some small houses
        if ((style === FAC.HOUSE || style === FAC.RANCH || (style === FAC.STUCCO && kind === KIND.HOUSE)) && h < 9 && w * d < 400 && hsh(i, 6) < 0.55) {
            G.gable(x, z, w + 0.6, d + 0.6, g + h, Math.min(w, d) * 0.28, -rot, [0x8a4a3a, 0x9a6a4a, 0x6a6e72, 0xb0703a, 0xcfc8b8][Math.floor(hsh(i, 7) * 5)]);
        } else if (h > 9 && w > 10 && d > 10 && Math.abs(rot) < 0.01 && hsh(i, 8) < 0.45) {
            G.roofStuff(x, z, w, d, g + h, h > 60, 0);
        }
        // names over the doors (on the front, at the top of the shop front)
        if (pois && b._ff !== undefined) {
            const f = b._ff, faceW = f === 0 || f === 2 ? w : d;
            const named = pois.map((p) => D.pois[p]).filter((p) => p.name && p.name.length <= 40);
            const big = kind === KIND.HOTEL || named.some((p) => p.kind === 'hotel');
            const list = big ? named.filter((p) => p.kind === 'hotel').slice(0, 1) : named.slice(0, Math.max(1, Math.floor(faceW / 7)));
            list.forEach((p, k) => {
                const text = p.name;
                const asp = signAspect(text, big ? 1 : 0);
                let sh = big ? Math.min(2.6, Math.max(1.2, faceW / 14)) : 0.95, sw = sh * asp;
                const maxW = faceW * (big ? 0.8 : 0.9 / list.length);
                if (sw > maxW) { sw = maxW; sh = sw / asp; }
                const along = big ? 0 : (-faceW / 2 + (k + 0.5) * faceW / list.length);
                const y = big ? g + Math.min(h - sh * 0.7, Math.max(6, h * 0.82)) : g + (shop ? 3.95 : Math.min(h - 0.8, 3.4));
                const pt = facePoint(x, z, w, d, rot, f, along, 0.14);
                ch.msigns.push({ x: pt.x, y, z: pt.z, rot: pt.yaw, w: sw, h: sh, text, look: big ? 1 : 0 });
            });
        }
    }
    // not on a street (the trees of the map stand in the medians of divided roads, which the game draws as one road)
    function offRoad(x, z, m) {
        const nr = plan.nearestRoad(x, z, 30);
        if (!nr) return true;
        // (nor on a junction's corners, where a turning car cuts across)
        for (const id of [nr.edge.a, nr.edge.b]) { const n = plan.nodes[id]; if (n.junction && Math.hypot(n.x - x, n.z - z) < Math.max(n.hx, n.hz) + 4) return false; }
        return nr.dist > [18.4, 11.6, 6, 8, 17, 6, 8.4][nr.edge.cls] / 2 + m;
    }
    // a point just outside face f of a turned box, `along` metres from its middle; and the
    // yaw of a plane facing out from it
    function facePoint(x, z, w, d, rot, f, along, out) {
        const c = Math.cos(rot), s = Math.sin(rot);
        let lx, lz, nx, nz;
        if (f === 0) { lx = along; lz = -d / 2 - out; nx = 0; nz = -1; }
        else if (f === 2) { lx = -along; lz = d / 2 + out; nx = 0; nz = 1; }
        else if (f === 1) { lx = w / 2 + out; lz = along; nx = 1; nz = 0; }
        else { lx = -w / 2 - out; lz = -along; nx = -1; nz = 0; }
        const wx = x + lx * c - lz * s, wz = z + lx * s + lz * c;
        const ox = nx * c - nz * s, oz = nx * s + nz * c;
        return { x: wx, z: wz, yaw: Math.atan2(ox, oz) };
    }
    // green blades with the names of the two streets, on a post at the junction's corners
    function streetSigns(n) {
        const names = [];
        for (let k = 0; k < 4; k++) { const ei = n.arms[k]; if (ei >= 0 && plan.edges[ei].name) names[k] = plan.edges[ei].name; }
        const ns = names[0] || names[2], ew = names[1] || names[3];
        if (!ns && !ew) return;
        for (const k of [0, 2]) {
            const ei = n.arms[k]; if (ei < 0) continue;
            const e = plan.edges[ei], o = plan.nodes[e.a === n.id ? e.b : e.a];
            const ax = (o.x - n.x) / e.len, az = (o.z - n.z) / e.len, rx = -az, rz = ax;
            const wdt = [18.4, 11.6, 6, 8, 17, 6, 8.4][e.cls] / 2 + 1.0;
            const along = (k % 2 === 0 ? n.hz : n.hx) + 2.2;
            const px = n.x + ax * along + rx * wdt, pz = n.z + az * along + rz * wdt, gy = H(px, pz);
            if (SIGNS_DRY && gy < -0.2) continue;      // (round 30: a city with `kerbsDry`: no sign post in the river by a bridge's foot)
            if (ew) ch.msigns.push({ x: px, y: gy + 4.6, z: pz, rot: Math.atan2(ax, az), w: 0.42 * signAspect(ew, 2), h: 0.42, text: ew, look: 2 });
            if (ns) ch.msigns.push({ x: px, y: gy + 5.1, z: pz, rot: Math.atan2(ax, az) + Math.PI / 2, w: 0.42 * signAspect(ns, 2), h: 0.42, text: ns, look: 2 });
            G.prop(G.PROP.BOLLARD, px, pz, 0);
        }
    }
    // palms in the parks and on the beach, containers on the port's open ground
    function landUse() {
        const step = 14, x0 = ch.x0, z0 = ch.z0, sz = ch.size;
        const port = new Set();
        for (let zz = z0 + step / 2; zz < z0 + sz; zz += step) for (let xx = x0 + step / 2; xx < x0 + sz; xx += step) {
            const cl = M.classAt(xx, zz);
            const hk = hsh(Math.round(xx * 7 + 99991), Math.round(zz * 3));
            const jx = xx + (hsh(Math.round(xx), Math.round(zz) + 5) - 0.5) * step * 0.8, jz = zz + (hsh(Math.round(xx) + 3, Math.round(zz)) - 0.5) * step * 0.8;
            if (G.isOcc(jx, jz) || !offRoad(jx, jz, 1.5)) continue;
            if (cl === LC.PARK || cl === LC.SPORT || cl === LC.CEMETERY) { if (hk < (cl === LC.PARK ? 0.22 : 0.06)) G.tree(jx, jz, hk < 0.15 ? G.TREE.PALM : G.TREE.BROAD, 0.85 + hk * 2); }
            else if (cl === LC.WOOD) { if (hk < 0.4) G.tree(jx, jz, hk < 0.1 ? G.TREE.PALM : G.TREE.BROAD, 0.7 + hk); }
            else if (cl === LC.BEACH) { if (hk < 0.05 && H(jx, jz) > 1.4) G.tree(jx, jz, G.TREE.PALM, 1 + hk * 4); }
            else if (cl === LC.PORT && ctx.containerYard && plan.district(xx, zz) === ctx.portId) port.add(`${Math.floor((xx - x0) / 56)},${Math.floor((zz - z0) / 56)}`);
        }
        // container blocks of 56 m where the port's ground is open
        for (const k of port) {
            const [a, b] = k.split(',').map(Number);
            const bx0 = x0 + a * 56 + 4, bz0 = z0 + b * 56 + 4, bx1 = bx0 + 48, bz1 = bz0 + 48;
            let ok = true;
            for (let q = 0; q <= 4 && ok; q++) for (let p = 0; p <= 4 && ok; p++) { const px = bx0 + p * 12, pz = bz0 + q * 12; if (G.isOcc(px, pz) || M.classAt(px, pz) !== LC.PORT || H(px, pz) < 1.5 || !offRoad(px, pz, 4)) ok = false; }
            if (ok && hsh(a + ch.ci * 13, b + ch.cj * 7) < 0.7) ctx.containerYard(bx0, bz0, bx1, bz1, H(bx0 + 24, bz0 + 24));
        }
    }
}

// The quarter's tall buildings for the far skyline (world/farring.js): every box of 20 m
// and more, as plain records, without building any chunk.
export function miamiSkyline(plan, tall = 20, tidy = plan.tidy || null) {
    const M = plan.miami; if (!M) return [];
    const B = M.data.bld, out = [];
    const sk = skipOf(M);
    for (let i = 0; i < B.n; i++) {
        if (B.h[i] < tall || (sk && sk[i])) continue;
        const fit = tidy ? tidy.fit(i) : null; if (tidy && !fit) continue;      // (round 22: the same box as the chunk builds)
        const x = fit ? fit.x : M.x0 + B.x[i], z = fit ? fit.z : M.z0 + B.z[i], g = Math.max(0.4, plan.heightAt(x, z));
        const dId = plan.district(x, z), ds = dId === 255 ? null : DISTRICTS[dId];
        const w = fit ? fit.w : B.w[i], d = fit ? fit.d : B.d[i];
        const style = (cityStyle || styleOf)(B.kind[i] & 15, ds ? ds.kind : 'old', DNAME(dId), B.h[i], w * d, hsh(i, 1));
        out.push({ x, z, y0: g - 2, w, d, h: B.h[i] + 2, bury: 2, style, seed: hsh(i, 2), rot: -B.rot[i] });
    }
    return out;
}
