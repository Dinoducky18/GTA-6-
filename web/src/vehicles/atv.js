// An ATV (a quad bike), made from the motorbike's code: the same engine, brakes,
// steering by turn radius and jumps (bike.js), but four fat wheels on two axles, a wide
// stance and no lean into the turn (the body rolls a little the other way, as a quad's
// does). Ridden like a motorbike: the rider sits astride, hands on the bars.
//
//   new Atv(world, name)    name: one of ATV_LIST (plain lettering of a real model)

import * as THREE from 'three';
import { merge, box, cyl } from '../core/geom.js';
import { buildWheelGeometry } from './carmodels.js';
import { setFinish } from './carmaterial.js';
import { Bike } from './bike.js';

const PAINT = [1, 0.3, 0.4, 0], TRIM = [0, 0.7, 0.2, 0], ALU = [0, 0.35, 0.85, 0], SEAT = [0, 0.85, 0, 0], HEAD = [0, 0.1, 0.5, 1], TAIL = [0, 0.2, 0.2, 2];
// name: [paint, power W, mass kg, top m/s, grip]
export const ATV_LIST = {
    'Yamaha Grizzly 700': [0x2a5a2a, 34000, 300, 25, 1.08],
    'Honda FourTrax Rancher': [0xb01818, 26000, 280, 22, 1.05],
    'Polaris Sportsman 570': [0x1c3f8a, 33000, 315, 24, 1.06],
};
export const ATV_NAMES = Object.keys(ATV_LIST);

const geoCache = new Map();
function atvGeometry(paint) {
    if (geoCache.has(paint)) return geoCache.get(paint);
    const p = [], W = 0xffffff;
    // frame and belly
    p.push(box(0.5, 0.12, 1.5, 0x1a1a1c, 0, 0.36, 0, TRIM));
    p.push(box(0.42, 0.3, 0.55, 0x3a3c40, 0, 0.48, 0.05, ALU));          // engine
    // front and rear plastics over the wheels, racks
    p.push(box(1.12, 0.12, 0.62, W, 0, 0.78, 0.58, PAINT, -0.08));
    p.push(box(1.1, 0.12, 0.58, W, 0, 0.78, -0.6, PAINT, 0.06));
    for (const s of [1, -1]) {
        p.push(box(0.3, 0.2, 0.55, W, s * 0.44, 0.7, 0.6, PAINT, -0.1, 0, s * 0.25));
        p.push(box(0.3, 0.2, 0.55, W, s * 0.44, 0.7, -0.6, PAINT, 0.1, 0, s * 0.25));
        p.push(box(0.04, 0.04, 0.5, 0x1a1a1c, s * 0.42, 0.9, 0.62, TRIM));
        p.push(box(0.04, 0.04, 0.5, 0x1a1a1c, s * 0.42, 0.9, -0.62, TRIM));
        p.push(box(0.12, 0.05, 0.3, 0x1a1a1c, s * 0.3, 0.42, -0.05, TRIM));       // foot boards
    }
    p.push(box(0.88, 0.04, 0.04, 0x1a1a1c, 0, 0.9, 0.86, TRIM), box(0.88, 0.04, 0.04, 0x1a1a1c, 0, 0.9, -0.86, TRIM));
    // tank and seat
    p.push(box(0.36, 0.2, 0.36, W, 0, 0.82, 0.22, PAINT));
    p.push(box(0.34, 0.12, 0.62, 0x141414, 0, 0.86, -0.22, SEAT));
    // bars, column, lamps
    p.push(cyl(0.025, 0.42, 0x2a2a2c, 0, 0.92, 0.45, TRIM, 6, -0.5, 0, 0));
    p.push(box(0.7, 0.035, 0.035, 0x1a1a1c, 0, 1.1, 0.36, TRIM));
    p.push(box(0.16, 0.08, 0.05, 0xfff4e0, 0.2, 0.8, 0.9, HEAD), box(0.16, 0.08, 0.05, 0xfff4e0, -0.2, 0.8, 0.9, HEAD));
    p.push(box(0.12, 0.06, 0.04, 0xff2010, 0, 0.74, -0.9, TAIL));
    // arms of the suspension
    for (const s of [1, -1]) {
        p.push(box(0.36, 0.04, 0.06, 0x2a2a2c, s * 0.3, 0.34, 0.6, ALU));
        p.push(cyl(0.035, 0.3, 0xc8a020, s * 0.24, 0.5, 0.58, [0, 0.4, 0.5, 0], 6, 0, 0, s * 0.5));
    }
    const g = merge(p);
    geoCache.set(paint, g);
    return g;
}

export class Atv extends Bike {
    constructor(world, name = ATV_NAMES[0], opts = {}) {
        super(world, 'Honda CRF450R', opts);
        const e = ATV_LIST[name] || ATV_LIST[ATV_NAMES[0]];
        this.name = name; this.quad = true;
        this.B = { paint: e[0], accent: 0x1a1a1a, power: e[1], mass: e[2], top: e[3], grip: e[4] };
        this.mass = this.B.mass + 80;
        setFinish(this.material, 'gloss', e[0]);
        // the body: its own shape, four wheels
        for (const c of this.bodyGroup.children.slice()) if (c !== this.rider) this.bodyGroup.remove(c);
        const body = new THREE.Mesh(atvGeometry(0xffffff), this.material);
        body.castShadow = true;
        this.bodyGroup.add(body);
        const wg = buildWheelGeometry(0.29, 0.24, 'five', 0x2a2a2a);
        const at = [[0.5, 0.62], [-0.5, 0.62], [0.5, -0.6], [-0.5, -0.6]];
        this.quadWheels = at.map(([x, z]) => { const m = new THREE.Mesh(wg, this.material); m.position.set(x, 0.29, z); m.rotation.order = 'YXZ'; m.castShadow = true; this.bodyGroup.add(m); return m; });
        this.wheelF = this.quadWheels[0]; this.wheelR = this.quadWheels[2];
        this.seatInfo = { ...this.seatInfo, front: { z: 0.62, r: 0.29, w: 0.24 }, rear: { z: -0.6, r: 0.29, w: 0.24 }, seat: this.seatInfo.seat ? { ...this.seatInfo.seat, y: 0.9 } : this.seatInfo.seat };
        this.hw = 0.62; this.hl = 1.0;
        this.camDist = 4.8; this.camHeight = 1.7;
        this.rental = true;
    }
    // a quad does not lean into the turn: a little body roll out of it instead
    updateQuat() { const e = this._qe || (this._qe = new THREE.Euler(0, 0, 0, 'YXZ')); e.set(this.pitch * 0.5 + this.gp, this.yaw, this.lean * 0.08); this.quat.setFromEuler(e); }
    syncVisual(alpha) {
        super.syncVisual(alpha);
        const q = this.quadWheels;
        for (let i = 0; i < 4; i++) { q[i].rotation.x = this.wheelSpin; q[i].rotation.y = i < 2 ? this.steer * 0.6 : 0; }
    }
}
