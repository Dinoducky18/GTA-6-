// What stands on the HD edition's new land beyond what its districts' kinds build by themselves
// (world/hd/hdplan.js says where it is). Called by world/districts/index.js, only in HD:
//
//   places(place, takeBlock)   the one-off places: Orange Hollow's diner, motel and store on its main
//                              street, a mall in Brisa Park, a hospital, police and fire stations, a
//                              campsite in Hammock Woods, the helipad at Sawtooth Field
//   claim(r, ds)               the cabins round Tallow Lake (wooden, a porch, a pickup), the helipad
//   coast(r, kind)             Tallow Lake's jetties
//   spots(C, add)              garages, gun shops, taxi ranks, hospitals, police, motorbikes, boats at
//                              the marina and the lake, light aircraft on Sawtooth Field's apron
//
// Built with lots.js's own primitives, so it streams with the chunks and draws in the same fields.

import { DISTRICTS } from '../plan.js';
import { FAC } from '../styles.js';
import { hash2 } from '../../core/rng.js';
import { HD_AIRPORT, TALLOW_LAKE, HD_PLACES } from './hdplan.js';

export function hdGenerators(G, { M, S, R }) {
    const { plan, rng, H, minH, box, plain, gable, parkedCar, sign, signOf, PROP, prop, seed } = G;
    const HD = DISTRICTS.filter((d) => d.hd);
    const byName = (n) => HD.find((d) => d.name === n);
    const inD = (id) => (r) => r.d0 === id;
    const lakeShore = (x, z) => Math.hypot(x - TALLOW_LAKE.x, (z - TALLOW_LAKE.z) * 1.25) - TALLOW_LAKE.r;
    // the helipad: a lot on the airport's land side, east of the terminal
    const HELI = { x: HD_AIRPORT.x + HD_AIRPORT.len / 2 - 120, z: HD_AIRPORT.z - HD_AIRPORT.b - 60 };

    function places(place, takeBlock) {
        const town = byName('Orange Hollow');
        if (town) {
            const [tx, tz] = town.seed, k = inD(town.id);
            place('diner', tx + 40, tz - 100, k); place('motel', tx - 60, tz + 220, k); place('store', tx + 30, tz + 60, k);
            place('church', tx - 200, tz - 160, k);
        }
        const brisa = byName('Brisa Park');
        if (brisa) { takeBlock(place('mall', brisa.seed[0] + 380, brisa.seed[1] - 120, inD(brisa.id)), 'mall', 2, 4, 4); place('fire', brisa.seed[0] - 300, brisa.seed[1] + 200, inD(brisa.id)); }
        const west = byName('Westwind');
        if (west) { place('church', west.seed[0] - 200, west.seed[1] + 150, inD(west.id)); place('police2', west.seed[0] + 150, west.seed[1] - 120, inD(west.id)); }
        const fin = byName('Banyan Financial District');
        if (fin) place('hospital2', fin.seed[0] + 420, fin.seed[1] + 380, inD(fin.id));
        const hv = byName('Calle Verde');
        if (hv) place('police2', hv.seed[0] + 260, hv.seed[1] + 200, inD(hv.id));
        const woods = byName('Hammock Woods');
        if (woods) { place('campsite', woods.seed[0] - 200, woods.seed[1] - 150, inD(woods.id)); place('campsite', woods.seed[0] + 300, woods.seed[1] + 250, inD(woods.id)); }
        const field = byName('Sawtooth Field');
        if (field) place('helipad', HELI.x, HELI.z, (r) => r.d0 === field.id);
    }

    // a lake cabin: a wooden house with a pitched roof and a porch on the side of the lake, a pickup in
    // the clearing, a fire ring and a canoe on the bank
    function cabin(r) {
        G.ground(r.x0, r.z0, r.x1, r.z1, 'grass');
        const n = r.w > 36 || r.d > 36 ? 2 : 1;
        for (let k = 0; k < n; k++) {
            const cx = n === 1 ? r.cx : r.cx + (k ? 1 : -1) * r.w / 4, cz = r.cz + rng.float(-3, 3);
            const w = rng.float(7, 10), d = rng.float(6, 8), g = minH(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2), h = rng.pick([3.0, 3.2, 5.6]);
            box(cx, cz, w, d, g, h, FAC.WOOD, 0, { tint: rng.float(0.8, 1.1) });
            gable(cx, cz, w + 0.8, d + 0.8, g + h, 2.0, 0, rng.pick([0x4a3a2c, 0x5b5f66, 0x6e3a2a, 0x3a4a3a]));
            // the porch towards the lake
            const tl = Math.atan2(TALLOW_LAKE.x - cx, TALLOW_LAKE.z - cz), fx = Math.sin(tl), fz = Math.cos(tl);
            plain(cx + fx * (d / 2 + 1.4), g + 0.3, cz + fz * (d / 2 + 1.4), w * 0.8, 0.2, 2.6, 0x8a6a4a, { rot: tl });
            if (rng.chance(0.7)) parkedCar(cx - fx * (d / 2 + 5), cz - fz * (d / 2 + 5), tl + Math.PI / 2, rng.pick(['pickup', 'suv', 'van']));
            G.cyl(cx + fz * 6, H(cx + fz * 6, cz - fx * 6), cz - fx * 6, 0.6, 0.25, 0x5a5650, { collide: false, kind: 1 });
            G.mark(cx - w / 2 - 1, cz - d / 2 - 1, cx + w / 2 + 1, cz + d / 2 + 1, 2);
        }
        (G.C.landmarks.cabins || (G.C.landmarks.cabins = [])).push({ x: r.cx, z: r.cz, y: H(r.cx, r.cz) });
    }
    // the helipad: a concrete square with the H, a windsock, a small hut
    function helipad(r) {
        G.ground(r.x0, r.z0, r.x1, r.z1, 'concrete');
        const g = minH(r.x0, r.z0, r.x1, r.z1) + 0.02;
        plain(r.cx, g, r.cz, 22, 0.08, 22, 0xb8b6b0);
        for (const s of [-1, 1]) plain(r.cx + s * 3, g + 0.08, r.cz, 1.2, 0.03, 9, 0xf4f4f0);
        plain(r.cx, g + 0.08, r.cz, 6, 0.03, 1.2, 0xf4f4f0);
        prop(PROP.WINDSOCK, r.x1 - 3, r.z0 + 3, 0.3);
        box(r.x0 + 5, r.z1 - 4, 6, 4, g, 3, FAC.MODERN, 0);
        G.C.lights.push({ x: r.cx, y: g + 0.4, z: r.cz, kind: 'lamp', gy: g, small: true });
        (G.C.landmarks.helipads || (G.C.landmarks.helipads = [])).push({ x: r.cx, z: r.cz, y: g });
    }

    function claim(r, ds) {
        if (!ds.hd) return false;
        const sp = G.special.get(r.lot);
        if (sp === 'helipad') { helipad(r); return true; }
        if ((ds.kind === 'woods' || ds.kind === 'forest') && !sp && G.cellLand(r)) {
            const d = lakeShore(r.cx, r.cz);
            if (d > 15 && d < 240 && hash2(r.i, r.j, seed + 613) < 0.55) { cabin(r); return true; }
        }
        return false;
    }
    function coast(r, kind) {
        if (kind !== 'woods' && kind !== 'forest' && kind !== 'farm') return false;
        if (lakeShore(r.cx, r.cz) > 120) return false;
        return hash2(r.i, r.j, seed + 614) < 0.4 ? R.lakeDock(r) : false;
    }

    function spots(C, add) {
        const sd = (d, dx = 0, dz = 0) => [d.seed[0] + dx, d.seed[1] + dz];
        const D = (n) => byName(n);
        const fin = D('Banyan Financial District'), hv = D('Calle Verde'), arts = D('Lumen Yards'), grove = D('Coquina Grove'), beach = D('Palmetto Beach');
        const brisa = D('Brisa Park'), town = D('Orange Hollow'), farm = D('Redbank Farms'), woods = D('Hammock Woods'), field = D('Sawtooth Field');
        if (arts) add(C.spots.garages, ...sd(arts, 160, 120), { name: 'Lumen Yards Customs' });
        if (town) add(C.spots.garages, ...sd(town, -120, 160), { name: 'Orange Hollow Garage' });
        if (hv) add(C.spots.gunshops, ...sd(hv, -150, 140), { name: 'Harbor Arms Calle Verde' });
        if (woods) add(C.spots.gunshops, ...sd(woods, 120, -200), { name: 'Harbor Arms Hammock Outfitters' });
        if (beach) add(C.spots.bikes, ...sd(beach, 0, -300), { name: 'Palmetto Beach Scooters', count: 3 });
        if (fin) add(C.spots.taxi, ...sd(fin, 60, -40), { name: 'Banyan taxi rank' });
        if (hv) add(C.spots.taxi, ...sd(hv, 40, 60), { name: 'Calle Verde taxi rank' });
        if (field) add(C.spots.taxi, HD_AIRPORT.x, HD_AIRPORT.z - HD_AIRPORT.b - 40, { name: 'Sawtooth Field taxi rank' });
        if (fin) add(C.spots.hospitals, ...sd(fin, 420, 380), { name: 'Banyan General Hospital' });
        if (town) add(C.spots.hospitals, ...sd(town, 200, -120), { name: 'Orange Hollow Clinic' });
        if (hv) add(C.spots.police, ...sd(hv, 260, 200), { name: 'Calle Verde precinct' });
        if (town) add(C.spots.police, ...sd(town, -90, -90), { name: "Orange Hollow sheriff's office" });
        if (brisa) add(C.spots.police, ...sd(brisa, 100, 300), { name: 'Brisa Park police' });
        void farm;
        // boats: in Coquina Grove's canals nearest the sound, off the yacht basin, on Tallow Lake
        const water = (x, z, dx, dz) => { for (let k = 0; k < 150; k++) { if (H(x, z) < -2.5) return [x, z]; x += dx * 6; z += dz * 6; } return null; };
        const canal = (plan.canals || []).filter((c) => { const d = DISTRICTS[plan.district((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2)] || {}; return d.hd; })
            .sort((a, b) => plan.inland((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2) - plan.inland((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2))[0];
        if (canal) { C.spots.boats.push({ x: (canal.x0 + canal.x1) / 2, z: (canal.z0 + canal.z1) / 2, kind: 0, hd: 'marina' }); C.spots.boats.push({ x: (canal.x0 + canal.x1) / 2, z: (canal.z0 + canal.z1) / 2 - 30, kind: 4, hd: 'marina' }); }
        const m = water(HD_PLACES.marina.x, HD_PLACES.marina.z, 1, 0);
        if (m) C.spots.boats.push({ x: m[0] + 40, z: m[1], kind: 6, hd: 'marina' }, { x: m[0] + 60, z: m[1] + 40, kind: 1, hd: 'marina' });
        const L = TALLOW_LAKE;
        C.spots.boats.push({ x: L.x, z: L.z + L.r * 0.3, kind: 0, hd: 'lake' }, { x: L.x + 60, z: L.z + L.r * 0.25, kind: 5, hd: 'lake' });
        // aircraft on Sawtooth Field's apron
        const A = HD_AIRPORT;
        for (let k = 0; k < 3; k++) { const x = A.x - 300 + k * 60, z = A.z - 150; C.spots.planes.push({ x, z, y: H(x, z), yaw: Math.PI / 2, kind: k, hd: true }); }
    }

    void M; void S;
    return { places, claim, coast, spots };
}

