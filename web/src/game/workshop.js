// Round 30: the drive-in tuning garage. Every tuning garage and body shop of the map has a garage
// front at the kerb: drive up and its roller door rolls up (with its rattle and motor), drive in,
// and the car rolls onto the bay of a workshop hall; the door comes down behind it. Inside:
//
//   - a two-post lift that takes the car up for work underneath (suspension, brakes, wheels, exhaust),
//   - three mechanics (the team) who walk to the car, work at it, and tune faster than the player alone,
//   - an engine stand with the engine being designed on it, and the same engine in the car's bay with the
//     bonnet up,
//   - a rolling road (dyno) under the bay, and a test drive out of the door and back,
//   - the screens: the engine designer (type what you want: vehicles/enginedesign.js), the auto-tuner,
//     gearbox and drive, suspension and brakes, wheels and tyres, weight and aero, exhaust, cooling,
//     nitrous and ECU, saved engines; the body shop (paint, finishes, wraps, kits, tint, lights, interior,
//     plate) and the service desk (repairs, showroom, your cars) open from here too.
//
// Every part changes the car's real driving numbers (vehicles/carbuild.js), shown before and after.
// What is bought is the car's `build` (game.carConfig.build, saved with the game). Nothing of the car
// is changed anywhere else any more: the body shops' and tuning garages' kerb rings only open the door.
//
// The hall is its own place, like the shooting range (range.js): built once, far out over the sea and
// high up, shown only while the player is in it. While inside it is midday and dry there.

import * as THREE from 'three';
import { box, cyl, merge } from '../core/geom.js';
import { makeTextTexture } from '../world/textures.js';
import { MINI } from '../core/edition.js';
import { SPECS, modelName } from '../vehicles/carmodels.js';
import { parsePrompt, computeEngine, encodeDesign, decodeDesign, cleanDesign, nameOf, LAYOUTS, FUELS, TURBO, BLOWER, stockDesign } from '../vehicles/enginedesign.js';
import { PARTS, WEIGHT, AERO, TUNE_GOALS, blankBuild, cleanBuild, buildSpec, performance, makeTuner, tuneCost, tuneHours, enginePrice, stockEngine } from '../vehicles/carbuild.js';
import { buildEngineMesh } from '../vehicles/enginemesh.js';
import { usd } from './prices.js';
import { makeLibrary, understand } from '../vehicles/enginelib.js';
import { ENGINE_LIBRARY_CORE } from '../data/enginelib_core.js';
import { askOnline } from '../vehicles/onlinedesigner.js';
import { setPartOpen } from '../vehicles/carparts.js';
import { softbodyRelease } from '../physics/softbody_game.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cash = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

// the hall: width (x), depth (z), height; the bay's centre; where it is
const HW = 20, HD = 17, HH = 6.4, BAYZ = 1.2, HY = 230;
const DOOR_W = 5.2, DOOR_H = 4.0;
// (round 31) the building round the hall, outside: the hall and a wall all round, its roof over the hall's ceiling
export const SHELL = { w: HW + 0.8, d: HD + 0.8, h: HH + 0.9 };
export const HALL = { w: HW, d: HD, h: HH, doorW: DOOR_W, doorH: DOOR_H };
const NAVY = 0x051a53, SKY = 0x00abeb, YELLOW = 0xffc837;
const TEAM = [{ name: 'Rosa', skin: 0x8a5a3a, hair: 0x1a1410 }, { name: 'Dev', skin: 0xc68c64, hair: 0x2a1a10 }, { name: 'Malik', skin: 0x5a3a28, hair: 0x111111 }];
const TABS = [['engine', 'Engine designer'], ['tune', 'Auto-tune'], ['drive', 'Gearbox and drive'], ['chassis', 'Suspension and brakes'], ['tyres', 'Wheels and tyres'], ['aero', 'Weight and aero'], ['extras', 'Exhaust, cooling, nitrous, ECU'], ['dyno', 'Dyno and test drive'], ['saves', 'Saved engines']];
const LIFT_TABS = new Set(['chassis', 'tyres', 'extras']);
const EXAMPLES = ['10-rotor engine with 2 superchargers and 4 turbos', 'twin-turbo 6.2 V8', 'inline-6 diesel 600 hp', 'electric quad motor', 'V16 with nitrous', '3 rotor turbo on E85', 'flat 6 boxer 4.0 high revving', 'supercharged 5.0 V8 twin screw'];

// baked light on a merged geometry's vertex colours (the hall is drawn without the scene's lights: it is always lit)
function bake(geo, k0 = 0.62) {
    const n = geo.attributes.normal.array, c = geo.attributes.color.array, mt = geo.attributes.aMat.array;
    for (let i = 0, j = 0; i < c.length; i += 3, j += 4) {
        if (mt[j + 3] > 0.5) continue;      // (a lamp stays full bright)
        const k = k0 + (1 - k0) * clamp(n[i + 1] * 0.75 + Math.abs(n[i]) * 0.35 + n[i + 2] * -0.1, 0, 1);
        c[i] *= k; c[i + 1] *= k; c[i + 2] *= k;
    }
    return geo;
}
const LAMP = [0, 1, 0, 1];
let basicMat = null;
function hallMat() { return basicMat || (basicMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); }

export class Workshop {
    constructor(game) {
        this.game = game;
        this.world = game.world;
        this.perfName = 'workshop';
        this.sites = [];
        this.state = null;          // null outside; { site, phase: 'in' | 'bay' | 'dyno' | 'out' | 'fade' ... }
        this.engineOn = false;      // the engine's sound while in the hall (audio.js)
        this.tab = 'engine';
        this.view = 'orbit'; this.yaw = 0.8; this.camT = 0;
        this.test = null;           // a test drive out on the road
        this.t = 0;
        this.findSites();
        this.css();
        this.buildScreen();
        game.systems.push(this);
        if (typeof window !== 'undefined') window.__SBS_GARAGE = this;
    }

    // ------------------------------------------------------------------ where the garages are
    findSites() {
        const g = this.game, W = this.world;
        const add = (x, z, yaw, name, kind, ref) => {
            // the door stands back from the kerb, facing the road: out = away from the road's middle
            const ox = -Math.cos(yaw), oz = Math.sin(yaw);
            const dx = x + ox * 5.2, dz = z + oz * 5.2;
            const y = W.groundAt(x, z) + 0.02;
            const s = { x, z, yaw, name, kind, ref, ox, oz, dx, dz, y, door: 0, doorGoal: 0, near: false, group: null, panel: null, sound: 0 };
            this.sites.push(s);
            return s;
        };
        if (g.activities) for (const m of g.activities.markers) if (m.type === 'garage' && m.spot) { const s = add(m.spot.x, m.spot.z, m.spot.yaw, m.name || 'Garage', 'tune', m); m.workshop = s; }
        if (g.bodyshop) for (const b of g.bodyshop.shops) { const s = add(b.x, b.z, b.yaw, b.name, 'body', b); b.workshop = s; }
        for (const s of this.sites) this.buildFront(s);
    }

    // The garage at the kerb (round 31, hd look: the owner saw "a body shop that is tiny outside and huge inside"): a whole
    // workshop building, as wide, as deep and as tall as the hall inside it (SHELL below: the hall and a wall's thickness all
    // round), its roller door where the hall's door is (the middle of its front, facing the road). The front: pillars with
    // chevrons, a lit sign band with the name, a canopy over the door, high strip windows down the sides, a parapet, roof
    // vents and a spray booth's stack. Behind the door a short bay with a lamp, seen when it is up. The city's buildings
    // that stood where it stands are taken out (as an open building's box is: world/interiors), and it has walls a car and
    // a person run into.
    buildFront(s) {
        const P = [], m = [0, 0.8, 0, 0];
        const body = s.kind === 'body';
        const wall = body ? 0x6a4a7e : 0x3e5a86, wall2 = body ? 0x7a5a90 : 0x4c6a96, trim = body ? 0xff6ad5 : SKY;
        const half = DOOR_W / 2 + 0.5, W2 = SHELL.w / 2, D = SHELL.d, Hs = SHELL.h;
        // the front, round the door: two piers to the corners, the band above the door to the roof
        const side = W2 - half;
        P.push(box(side, Hs, 0.4, wall, -(half + side / 2), Hs / 2, 0.2, m), box(side, Hs, 0.4, wall, half + side / 2, Hs / 2, 0.2, m));
        P.push(box(2 * half, Hs - DOOR_H, 0.4, wall, 0, DOOR_H + (Hs - DOOR_H) / 2, 0.2, m));
        // corrugated look: vertical ribs on the front piers and the sides
        for (let x = half + 0.6; x < W2 - 0.2; x += 0.7) for (const sx of [-1, 1]) P.push(box(0.12, Hs - 0.2, 0.05, wall2, sx * x, Hs / 2, -0.02, m));
        // sides and back (in their own mesh: a garage set into a building that holds the hall has only its front)
        const P0 = P, Q = [];
        Q.push(box(0.4, Hs, D, wall, -W2 + 0.2, Hs / 2, D / 2, m), box(0.4, Hs, D, wall, W2 - 0.2, Hs / 2, D / 2, m), box(2 * W2, Hs, 0.4, wall, 0, Hs / 2, D - 0.2, m));
        for (let z = 0.8; z < D - 0.4; z += 0.7) for (const sx of [-1, 1]) Q.push(box(0.05, Hs - 0.2, 0.12, wall2, sx * (W2 + 0.02), Hs / 2, z, m));
        // high strip windows down both sides (dark glass in a light frame)
        for (const sx of [-1, 1]) { Q.push(box(0.08, 0.9, D - 3, 0xd6dae0, sx * (W2 + 0.05), Hs - 1.6, D / 2, m)); Q.push(box(0.1, 0.7, D - 3.2, 0x1b2a3a, sx * (W2 + 0.07), Hs - 1.6, D / 2, [0, 0.15, 0.6, 0])); }
        // roof and parapet, a cap in the trim colour
        Q.push(box(2 * W2, 0.3, D, 0x2a2e36, 0, Hs - 0.15, D / 2, m));
        Q.push(box(2 * W2 + 0.1, 0.55, 0.3, wall2, 0, Hs + 0.27, D - 0.15, m));
        for (const sx of [-1, 1]) Q.push(box(0.3, 0.55, D, wall2, sx * (W2 - 0.1), Hs + 0.27, D / 2, m));
        // on the roof: two vent units and the spray booth's stack (a body shop) or an extractor (a tuning garage)
        Q.push(box(1.6, 0.9, 1.2, 0x9aa0a6, -W2 + 3, Hs + 0.45, D * 0.6, m), box(1.6, 0.9, 1.2, 0x9aa0a6, -W2 + 5.2, Hs + 0.45, D * 0.6, m));
        Q.push(cyl(0.35, body ? 2.6 : 1.4, 0x8a8f96, W2 - 3, Hs + (body ? 1.3 : 0.7), D * 0.7, m, 10));
        // the front's parapet and its cap
        P0.push(box(2 * W2 + 0.1, 0.55, 0.3, wall2, 0, Hs + 0.27, 0.15, m), box(2 * W2 + 0.14, 0.1, 0.34, trim, 0, Hs + 0.58, 0.15, m));
        // the canopy over the door, on two struts
        P.push(box(DOOR_W + 2.2, 0.16, 1.6, 0x2a2e36, 0, DOOR_H + 0.85, -0.8, m), box(DOOR_W + 2.2, 0.06, 0.06, trim, 0, DOOR_H + 0.76, -1.6, LAMP));
        // a person's door beside the roller door, with its step and a lamp over it
        P.push(box(1.0, 2.15, 0.06, 0x8a8f96, half + 1.6, 1.08, -0.02, m), box(0.06, 0.06, 0.06, 0x111111, half + 1.25, 1.05, -0.06, m), box(0.5, 0.12, 0.2, 0xfff6e0, half + 1.6, 2.5, -0.1, LAMP));
        // the bay behind the door: side walls, a back wall, its ceiling, the floor, a lamp (what is seen when the door is up)
        P.push(box(0.2, DOOR_H + 0.9, 4.6, 0x1a1d24, -half + 0.1, (DOOR_H + 0.9) / 2, 2.6, m), box(0.2, DOOR_H + 0.9, 4.6, 0x1a1d24, half - 0.1, (DOOR_H + 0.9) / 2, 2.6, m));
        P.push(box(DOOR_W + 1.4, DOOR_H + 0.9, 0.2, 0x15171c, 0, (DOOR_H + 0.9) / 2, 4.9, m), box(DOOR_W + 1.4, 0.2, 4.8, 0x1a1d24, 0, DOOR_H + 0.95, 2.6, m));
        P.push(box(DOOR_W + 0.9, 0.06, 4.7, 0x55585e, 0, 0.03, 2.6, m), box(2.4, 0.08, 0.3, 0xfff6e0, 0, DOOR_H - 0.1, 2.6, LAMP));
        // a concrete apron in front of the door, a darker plinth round the foot of the walls
        P.push(box(DOOR_W + 1.0, 0.05, 1.2, 0x8c8f94, 0, 0.025, -0.6, m));
        P.push(box(2 * W2 + 0.06, 0.5, 0.06, 0x2a2c30, 0, 0.25, -0.01, m));
        // yellow and black chevrons on the door's pillars
        for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) P.push(box(0.52, 0.22, 0.02, i % 2 ? 0x111111 : YELLOW, sx * half, 0.2 + i * 0.22, -0.03, m));
        // (one mesh, one draw: the whole building; set into a city building it takes the front's geometry alone)
        const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
        const grp = new THREE.Group();
        s.frontParts = P;
        s.shellMesh = new THREE.Mesh(merge([...P, ...Q]), mat);
        grp.add(s.shellMesh);
        // the sign over the door and the long band across the top of the front (lit: shown full bright at night too)
        const tex = makeTextTexture(body ? 'BODY SHOP  ·  GARAGE' : 'TUNING GARAGE', { w: 1024, h: 128, bg: '#051a53', color: '#ffc837', size: 84 });
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W + 1.2, 0.7), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
        sign.position.set(0, DOOR_H + 0.45, -0.03); sign.rotation.y = Math.PI;
        grp.add(sign);
        const band = makeTextTexture(String(s.name || (body ? 'Body shop' : 'Garage')).toUpperCase(), { w: 1024, h: 128, bg: body ? '#2a0b3d' : '#051a53', color: body ? '#ff6ad5' : '#00abeb', size: 78 });
        const bandM = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(2 * W2 - 2, 14), 1.25), new THREE.MeshBasicMaterial({ map: band, toneMapped: false }));
        bandM.position.set(0, Hs - 0.85, -0.03); bandM.rotation.y = Math.PI;
        if (!MINI) grp.add(bandM);      // (Mini: the sign over the door only, one draw less per garage)
        // the roller door: slats, moved up behind the lintel as it opens
        const Dr = [];
        for (let i = 0; i < 12; i++) Dr.push(box(DOOR_W, DOOR_H / 12 - 0.02, 0.06, i % 2 ? 0xa8b0bc : 0xb8c0cc, 0, (i + 0.5) * DOOR_H / 12, 0, [0, 0.5, 0.5, 0]));
        const panel = new THREE.Mesh(merge(Dr), mat);
        panel.position.z = 0.12;
        grp.add(panel);
        // facing the road: the group's -z points at the kerb
        grp.position.set(s.dx, s.y, s.dz);
        const rot = Math.atan2(s.ox, s.oz);
        grp.rotation.y = rot;
        grp.name = 'garage front';
        this.game.scene.add(grp);
        if (this.world.farCull) this.world.farCull.watch(grp);
        s.group = grp; s.panel = panel;
        // its footprint in the world (for the city's buildings it replaces, its walls, and the tests: window.__SBS_GARAGE)
        const cx = s.dx + s.ox * D / 2, cz = s.dz + s.oz * D / 2;
        s.shell = { x: cx, z: cz, w: 2 * W2, d: D, h: Hs, yaw: rot, ax: s.oz, az: -s.ox };
        // walls: the two front piers and everything behind the bay (the car goes in through the door before it reaches them)
        const cols = this.world.colliders;
        if (cols && cols.addOBB) {
            const a = -rot, y0 = s.y - 0.5, y1 = s.y + Hs + 0.6;
            const at = (lx, lz) => [s.dx + s.oz * lx * 1 + s.ox * lz, s.dz - s.ox * lx * 1 + s.oz * lz];
            // (the group's local x is (cos rot, -sin rot) = (oz, -ox) in the world, its local z is (ox, oz))
            const [bx, bz] = at(0, 5.2 + (D - 5.2) / 2);
            s.cols = [cols.addOBB(bx, bz, W2, (D - 5.2) / 2, a, y0, y1)];
            for (const sx of [-1, 1]) { const [px, pz] = at(sx * (half + side / 2), 2.6); s.cols.push(cols.addOBB(px, pz, side / 2, 2.6, a, y0, y1)); }
        }
        // (no tree or street furniture on the way in, nor in the building: world/keepoff.js, for the land built from now on)
        const K = this.world.plan && this.world.plan.keepOff;
        if (K && K.addPads) {
            const pts = [[-DOOR_W / 2 - 1, -7], [DOOR_W / 2 + 1, -7], [DOOR_W / 2 + 1, 0], [-DOOR_W / 2 - 1, 0], [-W2, 0], [W2, D]];
            const wx = pts.map(([a, b]) => s.dx + s.oz * a + s.ox * b), wz = pts.map(([a, b]) => s.dz - s.ox * a + s.oz * b);
            const pad = { x0: Math.min(...wx.slice(0, 4)), z0: Math.min(...wz.slice(0, 4)), x1: Math.max(...wx.slice(0, 4)), z1: Math.max(...wz.slice(0, 4)), layer: 'asphalt' };
            K.addPads([pad]);
            // (and the land already built: the trees standing there go now)
            const city = this.world.city;
            if (city && city.live && city.retree) for (const ch of city.live.values()) if (!Number.isFinite(ch.x0) || (ch.x0 < pad.x1 + 2 && ch.x0 + ch.size > pad.x0 - 2 && ch.z0 < pad.z1 + 2 && ch.z0 + ch.size > pad.z0 - 2)) {      // (the static content too: it has no square of its own)
                city.retree(ch, (t) => !(t.x > pad.x0 - 1 && t.x < pad.x1 + 1 && t.z > pad.z0 - 1 && t.z < pad.z1 + 1 && K.test(t.x, t.z, t.y, 0.3 * (t.s || 1) + 0.05, 'tree')));
                if (city.nature) { city.nature.removeChunk(ch); city.nature.addChunk(ch); }      // (its plants placed again, by the same rule)
            }
        }
        this.clearSite(s);
        // (the parked cars keep clear of it)
        if (this.game.parked && this.game.parked.clearAround) this.game.parked.clearAround(s.dx, s.dz, 6);
    }
    // What stands where the garage stands, asked now and then while the player is near (the land's buildings arrive as it
    // is built). (round 31) Either
    //   a building of the city stands behind the door, square to the street, and can hold the hall (its ground floor at
    //   least as wide, as deep and as tall as the hall and a wall): the garage is set into it, its front on that
    //   building's face (the door slid along the face, up to 6 m, to the middle of the room there is), and only the front
    //   is drawn; or
    //   none can: the garage is its own building (the shell), and the city's low buildings it stands in (up to 14 m) are
    //   taken out of the city's mesh with their solid colliders (world/interiors keeps that by where each box stands).
    clearSite(s) {
        if (s.host !== undefined && s.host !== null && s.hostDone) return 0;
        const city = this.world.city, I = this.game.interiors, S = s.shell;
        if (!city || !city.live || !S) return 0;
        const boxes = [];
        const R2 = (Math.hypot(SHELL.w, SHELL.d) / 2 + 40) ** 2;
        for (const ch of city.live.values()) if (Math.hypot(ch.cx - S.x, ch.cz - S.z) < (ch.rad || 160) + 40) for (const b of ch.boxes || []) if ((b.x - S.x) ** 2 + (b.z - S.z) ** 2 < R2 + (b.w * b.w + b.d * b.d) / 4) boxes.push(b);
        for (const b of (this.world.content && this.world.content.boxes) || []) if (Math.abs(b.x - S.x) < 80 && Math.abs(b.z - S.z) < 80) boxes.push(b);
        if (!boxes.length) return 0;
        // a box in the garage's frame: x across the front (from the door), z away from the road (from the door line)
        const ax = s.oz, az = -s.ox, local = (x, z) => [(x - s.dx) * ax + (z - s.dz) * az, (x - s.dx) * s.ox + (z - s.dz) * s.oz];
        const frame = (b) => {
            const a = -(b.rot || 0), c = Math.cos(a), sn = Math.sin(a);
            let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
            for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [lx, lz] = local(b.x + u * b.w / 2 * c - v * b.d / 2 * sn, b.z + u * b.w / 2 * sn + v * b.d / 2 * c); x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); z0 = Math.min(z0, lz); z1 = Math.max(z1, lz); }
            // square to the street: the box's sides along the garage's axes (within 2 degrees)
            const t = Math.atan2(az, ax) - a, sq = Math.abs(Math.sin(2 * t)) < 0.07;
            return { x0, x1, z0, z1, sq };
        };
        const W2 = SHELL.w / 2, D = SHELL.d, Hs = SHELL.h;
        if (!s.hostDone) {
            let host = null;
            for (const b of boxes) {
                const f = frame(b), g = this.world.groundAt(b.x, b.z), h = b.y0 + b.h - Math.max(g, s.y);
                if (!f.sq || f.z0 < -0.8 || f.z0 > 4 || f.x0 > -1 || f.x1 < 1) continue;      // (its face near the door line, the door in front of it)
                if (f.z1 - f.z0 < D || f.x1 - f.x0 < SHELL.w || h < Hs || b.y0 > s.y + 0.8) continue;
                const lo = f.x0 + W2, hi = f.x1 - W2, slide = Math.max(lo, Math.min(hi, 0));
                if (Math.abs(slide) > 6) continue;
                if (!host || f.z0 < host.f.z0) host = { b, f, slide };
            }
            s.hostDone = true;
            if (host) {
                // the door onto the face (6 cm proud of it: no flicker where two walls meet), slid to the middle of the room
                const along = host.f.z0 - 0.06;
                s.dx += ax * host.slide + s.ox * along; s.dz += az * host.slide + s.oz * along;
                s.group.position.set(s.dx, s.y, s.dz);
                s.shellMesh.geometry.dispose(); s.shellMesh.geometry = merge(s.frontParts);
                if (s.cols) { const cols = this.world.colliders; cols.removeList ? cols.removeList(s.cols.slice(0, 1)) : (s.cols[0].alive = false); }
                s.shell = { x: s.dx + s.ox * D / 2, z: s.dz + s.oz * D / 2, w: SHELL.w, d: D, h: Hs, yaw: S.yaw, host: { w: host.f.x1 - host.f.x0, d: host.f.z1 - host.f.z0, h: host.b.y0 + host.b.h - s.y } };
                s.host = host.b;
                return 0;
            }
            s.host = null;
        }
        // the shell stands alone: the low buildings it stands in go
        let n = 0;
        s.cleared = s.cleared || new Set();
        for (const b of boxes) {
            if (s.cleared.has(b) || b.h - (b.bury || 0) > 14) continue;
            const f = frame(b);
            if (f.x1 <= -W2 + 0.3 || f.x0 >= W2 - 0.3 || f.z1 <= 0.3 || f.z0 >= D - 0.3) continue;
            s.cleared.add(b);
            if (I && I.hideBox) I.hideBox(b);
            for (const c of this.world.colliders.query(b.x, b.z, 1)) if (Math.abs(c.x - b.x) < 0.05 && Math.abs(c.z - b.z) < 0.05 && !c.prop && Math.abs((c.hx || 0) - b.w / 2) < 0.05) c.alive = false;
            n++;
        }
        return n;
    }

    // ------------------------------------------------------------------ every frame of play (outside)
    update(dt) {
        const g = this.game;
        this.t += dt;
        if (g.state !== 'playing') return;
        const P = g.playerPos();
        const car = g.mode === 'drive' && g.vehicle && g.vehicle.type === 'car' ? g.vehicle : null;
        for (const s of this.sites) {
            const d = Math.hypot(P.x - s.dx, P.z - s.dz);
            if (d > 220) { if (s.door) { s.door = 0; s.doorGoal = 0; s.panel.position.y = 0; } continue; }
            if (!(s.hostDone && s.host) && (s.clearT = (s.clearT || 0) - dt) <= 0) { s.clearN = (s.clearN || 0) + 1; s.clearT = s.clearN < 30 ? 2 : 10; this.clearSite(s); }
            const want = car && d < 20 && Math.abs(P.y - s.y) < 6 && !(g.activities && g.activities.current) && !(g.police && g.police.wanted >= 3);
            s.doorGoal = want ? 1 : 0;
            this.moveDoor(s, dt, s.panel, true);
            if (want && d < 14) g.ui.hint(this.test && this.test.site === s ? `${s.name}: drive back in to finish the test drive` : `${s.name}: drive in through the door (customising, engine designer, dyno)`);
            else if (!car && d < 9 && g.mode === 'foot') g.ui.hint(`${s.name}: bring a car and drive in`);
            // in through the door: close to its opening, moving towards it, the door up
            if (car && s.door > 0.85) {
                const rx = car.pos.x - s.dx, rz = car.pos.z - s.dz;
                const along = rx * s.ox + rz * s.oz, across = -rx * s.oz + rz * s.ox;
                const vin = car.vel.x * s.ox + car.vel.z * s.oz;
                if (along > -3.2 && along < 1.5 && Math.abs(across) < DOOR_W / 2 && vin > 0.4) this.enter(s, car);
            }
        }
        // a test drive: its clock, and back to how it was if it runs out
        if (this.test) {
            const T = this.test;
            T.t -= dt;
            const c = T.car;
            if (T.t <= 0 || !c || g.vehicles.indexOf(c) < 0 || g.vehicle !== c) this.endTest(T.t <= 0 ? 'The test drive is over: the car is back as it was. Drive into a garage to buy the parts.' : 'Test drive given up: the car is back as it was.');
            else { const sec = Math.ceil(T.t); if (sec !== T.shown) { T.shown = sec; g.ui.mission(`Test drive: ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} left. Drive back into ${T.site.name}.`); } }
        }
    }

    // a roller door towards its goal, with its sound
    moveDoor(s, dt, panel, outside) {
        const before = s.door;
        s.door += clamp(s.doorGoal - s.door, -dt / 2.2, dt / 2.2);
        if (s.door !== before) {
            panel.position.y = smooth(s.door) * (DOOR_H - 0.25);
            panel.scale.y = 1 - smooth(s.door) * 0.9;
            const A = this.game.audio;
            if (A && A.ok && (!outside || this.game.camera.position.distanceTo(_v.set(s.dx, s.y + 2, s.dz)) < 60)) {
                s.sound -= dt;
                if (s.sound <= 0) { s.sound = 0.075; A.burst(0.05, 900 + Math.random() * 500, 0.05, 'bandpass', 2.5); if (Math.random() < 0.3) A.tone(95, 0.025, 0.12, 'sawtooth'); }
                if ((s.door === 0 || s.door === 1) && before !== s.door) A.thud();
            }
        }
    }

    // ------------------------------------------------------------------ in
    enter(site, car) {
        const g = this.game;
        if (this.state) return;
        // the test drive comes back to where it left
        const back = this.test && this.test.site === site ? this.test : null;
        this.fade(() => {
            this.buildHall();
            softbodyRelease(g, car);
            this.draft = null; this.base = null; this.perf = null; this.tuner = null;
            this.state = { site, phase: 'in', car, v: Math.min(3, Math.max(1.2, car.speed)), z: -HD / 2 - 0.2, liftH: 0, lift: 0, liftGoal: 0, dyno: null, bonnet: false, t: 0 };
            this.saved = this.saved && back ? this.saved : { hour: g.hour, weather: this.world.weather.setting, lights: car.lightsOn };
            g.hour = 12.5;
            this.world.weather.setting = 'clear'; this.world.weather.set('clear', true);
            g.state = 'workshop';
            g.input.releaseLock(); g.input.clearButtons();
            g.ui.showHud(false); g.ui.hideAll(); g.ui.mission(null);
            this.hall.visible = true;
            this.hallDoor.door = 1; this.hallDoor.doorGoal = 1; this.hallDoor.panel.position.y = DOOR_H - 0.25; this.hallDoor.panel.scale.y = 0.1;
            car.vel.set(0, 0, 0); car.angVel.set(0, 0, 0);
            car.controls.throttle = 0; car.controls.brake = 0; car.controls.steer = 0;
            this.placeCar(car, this.state.z, 0);
            for (const w of car.wheels) { w.grounded = true; w.comp = car.restComp; w.steer = 0; }
            car.body.receiveShadow = false;
            this.engineOn = true;
            if (g.audio && g.audio.vehicle) g.audio.vehicle.last = null;
            if (back) { this.test = null; g.ui.mission(null); }
            this.camPos = null;
            g.ui.big(site.name.toUpperCase(), 2);
            g.ui.message('Hold W (throttle) to roll onto the bay', 3);
        });
    }

    // the car at a place along the bay's line (z, the hall's local), lift height up
    placeCar(car, z, up) {
        const H = this.hallPos;
        const y = H.y + car.cg + 0.05 + car.restComp * 0 + up;
        car.pos.set(H.x, y, H.z + z);
        car.quat.set(0, 0, 0, 1);
        car.prevPos.copy(car.pos); car.prevQuat.copy(car.quat);
        car.vel.set(0, 0, 0); car.angVel.set(0, 0, 0);
    }

    // a fade to black and back, with the change in the middle
    fade(fn) {
        const el = this.fadeEl;
        el.style.opacity = '1';
        this.fadeBusy = true;
        setTimeout(() => { try { fn(); } catch (e) { console.warn('workshop', e); } setTimeout(() => { el.style.opacity = '0'; this.fadeBusy = false; }, 60); }, 330);
    }

    // ------------------------------------------------------------------ the hall
    buildHall() {
        if (this.hall) return;
        const g = this.game, plan = this.world.plan;
        // over deep water, in a corner of the map the shooting range does not use
        let cx = 1900, cz = -1440;
        for (const [x, z] of [[1900, -1440], [-1900, -1440], [1900, 1380], [-1900, 1380]]) if (!plan.heightAt || plan.heightAt(x, z) < -2) { cx = x; cz = z; break; }
        this.hallPos = { x: cx, y: HY, z: cz };
        const P = [], m = [0, 0.8, 0, 0];
        // floor, walls (a sky-blue band, the garage's colours), ceiling
        P.push(box(HW, 0.3, HD, 0x6c7078, 0, -0.15, 0, m));
        P.push(box(HW, 0.3, HD, 0x2a2e36, 0, HH + 0.15, 0, m));
        P.push(box(0.3, HH, HD, 0xd6dae0, -HW / 2 - 0.15, HH / 2, 0, m), box(0.3, HH, HD, 0xd6dae0, HW / 2 + 0.15, HH / 2, 0, m));
        P.push(box(HW, HH, 0.3, 0xd6dae0, 0, HH / 2, HD / 2 + 0.15, m));
        for (const sx of [-1, 1]) P.push(box(0.02, 0.5, HD, SKY, sx * (HW / 2 - 0.01), 1.4, 0, m));
        P.push(box(HW, 0.5, 0.02, SKY, 0, 1.4, HD / 2 - 0.01, m));
        P.push(box(HW, 1.1, 0.02, NAVY, 0, 0.55, HD / 2 - 0.01, m));
        for (const sx of [-1, 1]) P.push(box(0.02, 1.1, HD, NAVY, sx * (HW / 2 - 0.01), 0.55, 0, m));
        // the front wall round the door opening
        const side = (HW - DOOR_W) / 2;
        P.push(box(side, HH, 0.3, 0xd6dae0, -(DOOR_W / 2 + side / 2), HH / 2, -HD / 2 - 0.15, m), box(side, HH, 0.3, 0xd6dae0, DOOR_W / 2 + side / 2, HH / 2, -HD / 2 - 0.15, m));
        P.push(box(DOOR_W, HH - DOOR_H, 0.3, 0xd6dae0, 0, DOOR_H + (HH - DOOR_H) / 2, -HD / 2 - 0.15, m));
        // the floor's markings: the bay, yellow lines, a walkway
        for (const sx of [-1, 1]) P.push(box(0.12, 0.01, 7.2, YELLOW, sx * 1.75, 0.006, BAYZ, m));
        P.push(box(3.62, 0.01, 0.12, YELLOW, 0, 0.006, BAYZ + 3.6, m));
        for (let i = 0; i < 8; i++) P.push(box(0.6, 0.012, 0.3, i % 2 ? 0x111111 : YELLOW, -1.75 + i * 0.5, 0.007, -HD / 2 + 0.25, m));
        // lamps along the ceiling
        for (let i = -2; i <= 2; i++) for (const sx of [-1, 1]) P.push(box(0.35, 0.06, 2.6, 0xfffbf0, sx * 3.2, HH - 0.05, i * 3.2, LAMP));
        // the rolling road: a pit and its drums (the drums turn: see this.drums)
        P.push(box(3.0, 0.02, 0.9, 0x22252b, 0, 0.004, BAYZ + 1.45, m), box(3.0, 0.02, 0.9, 0x22252b, 0, 0.004, BAYZ - 1.45, m));
        // the two-post lift's posts and their feet
        for (const sx of [-1, 1]) { P.push(box(0.32, 3.9, 0.32, 0xc8102e, sx * 1.55, 1.95, BAYZ, m)); P.push(box(0.6, 0.06, 0.7, 0x3a3e46, sx * 1.55, 0.03, BAYZ, m)); P.push(box(0.12, 0.12, 0.34, 0x111111, sx * 1.55, 3.92, BAYZ, m)); }
        P.push(box(3.4, 0.14, 0.2, 0xc8102e, 0, 3.98, BAYZ, m));
        // workbench and tool chests along the right wall, a tyre rack and shelves at the back, oil drums
        P.push(box(0.8, 0.9, 3.6, 0x5a3e28, HW / 2 - 0.6, 0.45, -2.5, m), box(0.85, 0.05, 3.7, 0x8a8f96, HW / 2 - 0.6, 0.92, -2.5, m));
        P.push(box(0.6, 1.1, 1.0, 0xc8102e, HW / 2 - 0.5, 0.55, 0.6, m), box(0.62, 0.05, 1.02, 0x2a2c30, HW / 2 - 0.5, 1.12, 0.6, m));
        for (let k = 0; k < 6; k++) P.push(box(0.61, 0.012, 0.9, 0x8a1020, HW / 2 - 0.5, 0.15 + k * 0.17, 0.6, m));
        for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) P.push(cyl(0.33, 0.24, 0x16171a, -6 + i * 0.6, 0.4 + j * 0.75, HD / 2 - 0.5, m, 10, Math.PI / 2, 0, Math.PI / 2));
        P.push(box(3.4, 0.05, 0.55, 0x4a4e56, -4.8, 0.82, HD / 2 - 0.45, m), box(3.4, 0.05, 0.55, 0x4a4e56, -4.8, 1.6, HD / 2 - 0.45, m));
        for (let i = 0; i < 4; i++) { P.push(box(0.5, 0.4, 0.5, [SKY, YELLOW, 0x1f7a3a, 0xff6a13][i], 3.5 + i * 1.3, 0.2, HD / 2 - 0.5, m)); P.push(box(3.6, 0.05, 0.6, 0x4a4e56, 5.4, 1.4, HD / 2 - 0.4, m)); }
        for (let i = 0; i < 3; i++) P.push(cyl(0.3, 0.9, [0x1e5bd8, 0xc8102e, 0x1f7a3a][i], -HW / 2 + 0.6 + i * 0.65, 0.45, -HD / 2 + 1.2, m, 12));
        // the engine stand (an engine is put on it: this.standMesh) and the tuning computer on its cart
        P.push(box(0.9, 0.06, 0.9, 0x2a2c30, -5.5, 0.03, 2.5, m), box(0.1, 0.9, 0.1, 0x2a2c30, -5.5, 0.48, 2.5, m), box(0.9, 0.06, 0.1, 0x2a2c30, -5.5, 0.93, 2.5, m));
        P.push(box(0.7, 0.85, 0.5, 0x3a3e46, 3.4, 0.43, -1.2, m), box(0.5, 0.33, 0.03, 0x111111, 3.4, 1.05, -1.32, m), box(0.46, 0.28, 0.01, SKY, 3.4, 1.05, -1.34, LAMP));
        // the brand: a wall sign
        const geo = bake(merge(P));
        const hall = new THREE.Group();
        hall.name = 'workshop hall';
        const mesh = new THREE.Mesh(geo, hallMat());
        mesh.frustumCulled = false;
        hall.add(mesh);
        const signTex = makeTextTexture('SBS PERFORMANCE  ·  ENGINES  ·  DYNO', { w: 1024, h: 128, bg: '#051a53', color: '#ffc837', size: 64 });
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 1), new THREE.MeshBasicMaterial({ map: signTex, fog: false, toneMapped: false }));
        sign.position.set(0, 4.6, HD / 2 - 0.02); sign.rotation.y = Math.PI;
        hall.add(sign);
        // the hall's roller door, seen from inside (in front of the opening, slid up behind the wall above it)
        const D = [];
        for (let i = 0; i < 12; i++) D.push(box(DOOR_W - 0.05, DOOR_H / 12 - 0.02, 0.06, i % 2 ? 0xa8b0bc : 0xb8c0cc, 0, (i + 0.5) * DOOR_H / 12, 0, [0, 0.5, 0.5, 0]));
        const panel = new THREE.Mesh(bake(merge(D), 0.8), hallMat());
        panel.position.set(0, 0, -HD / 2 - 0.34);
        hall.add(panel);
        this.hallDoor = { door: 1, doorGoal: 1, panel, sound: 0, dx: 0, dz: 0, y: 0 };
        // the outside, beyond the opening: a strip of street lit by day
        const out = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W + 2, 0.1, 10), new THREE.MeshBasicMaterial({ color: 0x4a4d52, fog: false }));
        out.position.set(0, -0.05, -HD / 2 - 5.2); hall.add(out);
        const wallOut = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshBasicMaterial({ color: 0xbfe6f7, fog: false }));
        wallOut.position.set(0, 6, -HD / 2 - 10); hall.add(wallOut);
        // the lift's arms (they rise with the car)
        const arms = [];
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) arms.push(box(1.2, 0.08, 0.14, 0xb0b4ba, sx * 0.95, 0.0, BAYZ + sz * 0.75, m, 0, sz * sx * 0.35, 0));
        this.arms = new THREE.Mesh(bake(merge(arms)), hallMat());
        this.arms.position.y = 0.12;
        hall.add(this.arms);
        // the dyno's drums: four, under the wheels (moved to the car's axles when it arrives)
        const drumGeo = bake(merge([cyl(0.2, 1.0, 0x9aa0a8, 0, 0, 0, m, 12, 0, 0, Math.PI / 2), box(1.0, 0.02, 0.02, 0x22252b, 0, 0.2, 0, m)]), 0.7);
        this.drums = [];
        for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(drumGeo, hallMat()); d.position.set((i % 2 ? 1 : -1) * 0.8, -0.1, BAYZ + (i < 2 ? 1.45 : -1.45)); hall.add(d); this.drums.push(d); }
        // the team
        this.team = TEAM.map((t, i) => this.mechanic(t, i, hall));
        hall.position.set(cx, HY, cz);
        hall.visible = false;
        g.scene.add(hall);
        this.hall = hall;
    }

    // a mechanic: a figure of boxes in navy overalls with a yellow stripe, arms and legs on pivots
    mechanic(t, i, hall) {
        const m = [0, 0.8, 0, 0];
        const grp = new THREE.Group();
        const body = new THREE.Mesh(bake(merge([box(0.42, 0.62, 0.24, NAVY, 0, 1.2, 0, m), box(0.43, 0.06, 0.25, YELLOW, 0, 1.1, 0, m), box(0.36, 0.2, 0.22, NAVY, 0, 0.82, 0, m),
            box(0.2, 0.24, 0.22, t.skin, 0, 1.68, 0, m), box(0.22, 0.08, 0.24, t.hair, 0, 1.82, -0.01, m), box(0.24, 0.03, 0.12, NAVY, 0, 1.8, 0.12, m)]), 0.7), hallMat());
        grp.add(body);
        const limb = (w, h, col, x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); const ms = new THREE.Mesh(bake(merge([box(w, h, w, col, 0, -h / 2, 0, m), box(w * 1.05, 0.12, w * 1.4, col === NAVY ? 0x16171a : t.skin, 0, -h + 0.04, col === NAVY ? 0.04 : 0, m)]), 0.7), hallMat()); p.add(ms); grp.add(p); return p; };
        const legL = limb(0.16, 0.74, NAVY, -0.1, 0.76), legR = limb(0.16, 0.74, NAVY, 0.1, 0.76);
        const armL = limb(0.12, 0.6, NAVY, -0.28, 1.48), armR = limb(0.12, 0.6, NAVY, 0.28, 1.48);
        const home = [[HW / 2 - 1.6, -2.5], [-4.8, 2.5], [2.6, -2.2]][i];
        grp.position.set(home[0], 0, home[1]);
        hall.add(grp);
        return { ...t, grp, legL, legR, armL, armR, x: home[0], z: home[1], home, tx: home[0], tz: home[1], face: 0, act: 'idle', phase: i * 1.7, crouch: 0 };
    }

    // ------------------------------------------------------------------ every frame inside (state 'workshop')
    frame(dt) {
        const g = this.game, S = this.state;
        if (!S) return;
        const car = S.car;
        S.t += dt; this.t += dt;
        const inp = g.input.state;
        // ---- the car: rolling in, on the bay, rolling out
        if (S.phase === 'in' || S.phase === 'out') {
            const want = S.phase === 'in' ? (inp.throttle > 0.1 ? 3.2 : inp.brake > 0.1 ? -2 : 0) : (inp.brake > 0.1 ? -2.6 : inp.throttle > 0.1 ? 2 : 0);
            S.v += clamp(want - S.v, -4 * dt, 3 * dt);
            if (S.phase === 'in') {
                const room = BAYZ - S.z;
                if (S.v > 0) S.v = Math.min(S.v, Math.sqrt(Math.max(0, 2 * 3.2 * room)));
                S.z += S.v * dt;
                if (S.z < -HD / 2 - 0.4) { S.z = -HD / 2 - 0.4; S.v = Math.max(0, S.v); }
                if (room < 0.02 && Math.abs(S.v) < 0.05) { S.z = BAYZ; S.v = 0; this.arrive(); }
            } else {
                S.z += S.v * dt;
                if (S.z > BAYZ) { S.z = BAYZ; S.v = 0; }
                if (S.z < -HD / 2 - car.spec.L * 0.55 && !this.fadeBusy) this.outside();
            }
            this.placeCar(car, S.z, 0);
            for (const w of car.wheels) { w.omega = S.v / car.spec.wr; w.grounded = true; }
            car.rpm = (car.spec.idle || 800) + Math.abs(S.v) * 250; car.load = Math.abs(want) > 0 ? 0.35 : 0; car.controls.throttle = car.load; car.speedKmh = Math.abs(S.v) * 3.6;
            car.gear = S.v < -0.05 ? -1 : 1;
        } else {
            // the lift: up for the tabs about what is underneath
            S.liftGoal = S.phase === 'bay' && LIFT_TABS.has(this.tab) && !(this.tuner && !this.tuner.done) && this.game.ui.current === 'workshop' ? 1 : 0;
            const before = S.lift;
            S.lift += clamp(S.liftGoal - S.lift, -dt / 3, dt / 3);
            if (S.lift !== before && g.audio && g.audio.ok) { S.liftSnd = (S.liftSnd || 0) - dt; if (S.liftSnd <= 0) { S.liftSnd = 0.25; g.audio.tone(62, 0.03, 0.3, 'sawtooth'); } }
            S.liftH = smooth(S.lift) * 1.75;
            this.placeCar(car, BAYZ, S.liftH);
            for (const w of car.wheels) { w.grounded = S.liftH < 0.03; if (!w.grounded) w.omega *= Math.exp(-dt * 0.8); }
            if (S.phase === 'dyno') this.dynoStep(dt);
            else { car.rpm += ((car.spec.idle || 800) - car.rpm) * Math.min(1, dt * 3); car.load = 0; car.controls.throttle = 0; car.speedKmh = 0; for (const w of car.wheels) if (w.grounded) w.omega = 0; }
            if (this.arms) this.arms.position.y = 0.12 + S.liftH;
        }
        this.moveDoor(this.hallDoor, dt, this.hallDoor.panel, false);
        // ---- the tuner runs a few tries a frame (alone: slowly; the team: faster)
        if (this.tuner && !this.tuner.done && S.phase === 'bay') {
            this.tuneAcc = (this.tuneAcc || 0) + dt * (this.tuneTeam ? 14 : 5);
            let n = 0;
            while (this.tuneAcc >= 1 && !this.tuner.done && n < 6) { this.tuneAcc -= 1; this.tuner.step(); n++; }
            if (this.tuner.done) this.tuneDone();
            if (n) this.renderTuneLive();
        }
        // ---- the bonnet up (engine tab), the engine in the bay
        const wantBonnet = S.phase === 'bay' && !!this.draft && this.game.ui.current === 'workshop' && (this.tab === 'engine' || this.tab === 'tune');
        if (wantBonnet !== S.bonnet) { S.bonnet = wantBonnet; this.openBay(wantBonnet); }
        car.syncVisual(1, dt);
        this.animTeam(dt);
        this.camera(dt);
        // apply a change of the draft (sliders) at most a few times a second
        if (this.dirty && (this.dirtyT -= dt) <= 0) { this.dirty = false; this.applyDraft(); }
        if (g.input.consume('pause')) this.back();
    }

    // on the bay: the door comes down, the team comes over, the screen opens
    arrive() {
        const g = this.game, S = this.state;
        S.phase = 'bay';
        this.hallDoor.doorGoal = 0;
        // (the doors shut: nobody gets out on the bay)
        if (S.car.parts) for (const n in S.car.parts) if (/door/i.test(n)) setPartOpen(S.car, n, 0);
        // the drums under the axles
        const W = S.car.model.wheels;
        if (W && W.length >= 4 && this.drums) for (let i = 0; i < 4; i++) this.drums[i].position.set(W[i].x > 0 ? 0.8 : -0.8, -0.1, BAYZ + W[i].z);
        setTimeout(() => { if (this.state === S && S.phase === 'bay') this.openScreen(); }, 700);
    }

    // ------------------------------------------------------------------ the screen
    openScreen() {
        const g = this.game, S = this.state, car = S.car;
        this.base = car.build ? cleanBuild(car.build) : blankBuild();
        this.draft = JSON.parse(JSON.stringify(this.base));
        if (this.test && this.test.draft) { this.draft = this.test.draft; }
        this.baseTune = { ...car.tune };
        this.basePerf = this.perfOf(this.base);
        this.designD = this.draft.engine ? { ...this.draft.engine } : stockEngine(car.kind, SPECS[car.kind]).design;
        this.designRes = computeEngine(this.designD);
        this.designNotes = []; this.understood = [];
        this.applyDraft();
        g.ui.show('workshop');
        this.render();
    }

    // performance of a build on this car (without touching the car)
    perfOf(build) {
        const car = this.state.car, base = SPECS[car.kind];
        const { spec, info } = buildSpec(car.kind, base, build, car.look || null);
        const tk = car.tune || {}, eng = build && build.engine && !build.engine.stock;
        // (the old upgrade stages on top, as car.js does)
        if (!eng) { spec.power *= 1 + 0.12 * (tk.engine || 0) + 0.15 * (tk.turbo || 0) + 0.13 * (tk.super || 0); spec.torque *= 1 + 0.1 * (tk.engine || 0) + 0.18 * (tk.turbo || 0) + 0.15 * (tk.super || 0); }
        spec.mass *= 1 + 0.06 * (tk.armour || 0); spec.brake *= 1 + 0.12 * (tk.brakes || 0); spec.grip *= 1 + 0.06 * (tk.tyres || 0);
        const p = performance(spec, { design: eng ? build.engine : stockEngine(car.kind, base).design });
        p.reliability = Math.round(info.reliability); p.engine = info.engine; p.notes = info.notes; p.massList = info.mass;
        return p;
    }

    // the draft onto the car (live preview) and its numbers
    applyDraft() {
        const S = this.state; if (!S) return;
        const car = S.car;
        car.build = cleanBuild(this.draft);
        car.applyTune();
        if (car.rimK !== undefined) { /* the wheels' look is the body shop's */ }
        this.perf = this.perfOf(this.draft);
        if (S.bonnet) this.openBay(true);
        if (this.game.audio && this.game.audio.vehicle) this.game.audio.vehicle.last = null;
        this.renderStats();
    }
    change() { this.dirty = true; this.dirtyT = 0.12; }

    css() {
        if (typeof document === 'undefined' || $('workshop-css')) return;
        const st = document.createElement('style');
        st.id = 'workshop-css';
        st.textContent = `
#workshop { background: none; align-items: flex-end; padding-right: 1.2vw; }
@media (max-aspect-ratio: 5/4) { #workshop { align-items: center; padding-right: 0; } }
.wsbox { width: min(50rem, 56vw); }
@media (max-aspect-ratio: 5/4) { .wsbox { width: 96vw; } }
#wsbody { flex: 1 1 auto; min-height: 0; overflow: auto; padding-right: 0.25rem; scrollbar-width: thin; display: flex; flex-direction: column; gap: 0.45rem; }
#wsmoney b { color: var(--good); font-size: 1.2rem; }
.wsbody .group { border: 1px solid var(--line); border-radius: var(--radius-s); padding: 0.5rem 0.6rem; }
.wsbody .group h3 { font-size: 0.78rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--aqua); margin: 0 0 0.35rem; }
.wsbody .opts { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.wsbody textarea { width: 100%; min-height: 3.2rem; resize: vertical; font: 600 0.95rem var(--font); padding: 0.45rem 0.6rem; border-radius: var(--radius-s); border: 1px solid var(--line-strong); background: rgba(5, 10, 30, 0.6); color: var(--ink); box-sizing: border-box; }
.wsbody input[type=text] { font: 600 0.85rem var(--font); padding: 0.3rem 0.5rem; border-radius: var(--radius-s); border: 1px solid var(--line-strong); background: rgba(5, 10, 30, 0.6); color: var(--ink); min-width: 0; flex: 1; }
.wsbody .sl { display: grid; grid-template-columns: 9.5rem minmax(0, 1fr) 5.2rem; gap: 0.25rem 0.6rem; align-items: center; font-size: 0.8rem; }
.wsbody .sl input[type=range] { width: 100%; accent-color: #00abeb; }
.wsbody .sl select { font: 600 0.8rem var(--font); background: rgba(5, 10, 30, 0.7); color: var(--ink); border: 1px solid var(--line-strong); border-radius: 0.3rem; padding: 0.15rem 0.3rem; }
.wsbody .chips { display: flex; flex-wrap: wrap; gap: 0.25rem; font-size: 0.75rem; }
.wsbody .chip { background: rgba(0, 171, 235, 0.18); border: 1px solid rgba(0, 171, 235, 0.5); border-radius: 1rem; padding: 0.1rem 0.5rem; }
.wsbody ul { margin: 0.2rem 0 0; padding-left: 1.1rem; font-size: 0.8rem; line-height: 1.35; }
.wsbody .big { display: flex; flex-wrap: wrap; gap: 0.5rem 1.1rem; font-size: 0.82rem; }
.wsbody .big b { color: #ffc837; font-size: 1.05rem; }
.wsbody canvas.chart { width: 100%; height: 11rem; background: rgba(5, 26, 83, 0.55); border-radius: 0.4rem; }
.wsbody .bar { height: 0.5rem; border-radius: 0.3rem; background: rgba(255, 246, 238, 0.15); overflow: hidden; }
.wsbody .bar i { display: block; height: 100%; background: linear-gradient(90deg, #00abeb, #ffc837); }
.wsbody .code { font: 700 0.85rem ui-monospace, monospace; letter-spacing: 0.04em; user-select: all; background: rgba(5, 10, 30, 0.6); padding: 0.2rem 0.4rem; border-radius: 0.3rem; word-break: break-all; }
.wsstats { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.15rem 0.5rem; font-size: 0.72rem; margin-top: 0.45rem; padding-top: 0.45rem; border-top: 1px solid var(--line); }
.wsstats div { display: flex; flex-direction: column; }
.wsstats span { opacity: 0.75; }
.wsstats b { font-size: 0.86rem; }
.wsstats .up { color: var(--good); } .wsstats .dn { color: var(--bad); }
#wsfoot { margin-top: 0.5rem; }
#wsfoot button { font-size: 0.82rem; padding: 0.45rem 0.8rem; }
#wsfade { position: fixed; inset: 0; background: #000; opacity: 0; pointer-events: none; transition: opacity 0.3s; z-index: 60; }
.wsbody table { border-collapse: collapse; font-size: 0.78rem; width: 100%; }
.wsbody td, .wsbody th { padding: 0.12rem 0.35rem; border-bottom: 1px solid var(--line); text-align: right; }
.wsbody td:first-child, .wsbody th:first-child { text-align: left; }
`;
        document.head.appendChild(st);
    }

    buildScreen() {
        if (typeof document === 'undefined') return;
        const ui = this.game.ui;
        const el = document.createElement('div');
        el.id = 'workshop';
        el.className = 'screen panel hidden';
        el.innerHTML = `<div class="panelbox shopbox wsbox">
            <div class="shophead"><h2 id="wstitle">Garage</h2><div id="wsmoney"></div></div>
            <div class="shoptabs" id="wstabs"></div>
            <div id="wsbody" class="shop wsbody"></div>
            <div id="wsstats" class="wsstats"></div>
            <div class="menu row" id="wsfoot"><button data-w="out">Drive out</button><button data-w="body">Paint, body and looks</button><button data-w="desk">Service desk</button><button data-w="reset">Reset</button><button data-w="buy" class="primary" id="wsbuy">Buy</button></div>
        </div>`;
        const anchor = $('bodyshop') || $('garage');
        if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(el, anchor.nextSibling); else (($('app')) || document.body).appendChild(el);
        if (!ui.screens.includes('workshop')) ui.screens.push('workshop');
        this.el = el; this.body = $('wsbody');
        const fade = document.createElement('div'); fade.id = 'wsfade'; document.body.appendChild(fade); this.fadeEl = fade;
        el.addEventListener('click', (e) => { const b = e.target.closest('[data-w]'); if (b && el.contains(b)) this.act(b.dataset, b); });
        el.addEventListener('input', (e) => this.onInput(e.target, false));
        el.addEventListener('change', (e) => this.onInput(e.target, true));
        // typing a prompt or a name is not driving: the keys stay in the box
        el.addEventListener('keydown', (e) => {
            if (!/^(TEXTAREA|INPUT)$/.test(e.target.tagName) || e.target.type === 'range') return;
            if (e.code === 'Enter' && e.target.id === 'wsprompt' && !e.shiftKey) { e.preventDefault(); this.act({ w: 'design' }); }
            else if (e.code === 'Escape') e.target.blur();
            e.stopPropagation();
        });
        el.addEventListener('keyup', (e) => { if (/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) e.stopPropagation(); });
        // drag on the picture turns the view
        el.addEventListener('pointerdown', (e) => { if (e.target.closest('.panelbox')) return; this.drag = { x: e.clientX, yaw: this.yaw }; });
        window.addEventListener('pointermove', (e) => { if (this.drag) this.yaw = this.drag.yaw - (e.clientX - this.drag.x) * 0.008; });
        window.addEventListener('pointerup', () => { this.drag = null; });
    }

    render() {
        const g = this.game, S = this.state;
        if (!S || !this.el) return;
        $('wstitle').textContent = `${S.site.name}: ${modelName(S.car.kind)}`;
        $('wsmoney').innerHTML = `<b>${cash(g.money)}</b>`;
        $('wstabs').innerHTML = TABS.map(([k, n]) => `<button data-w="tab" data-v="${k}" class="${this.tab === k ? 'on' : ''}">${n}</button>`).join('');
        const page = { engine: () => this.pageEngine(), tune: () => this.pageTune(), drive: () => this.pageDrive(), chassis: () => this.pageChassis(), tyres: () => this.pageTyres(), aero: () => this.pageAero(), extras: () => this.pageExtras(), dyno: () => this.pageDyno(), saves: () => this.pageSaves() }[this.tab];
        this.body.innerHTML = page ? page() : '';
        this.renderStats();
        this.drawCharts();
    }

    // the numbers, before and after, and the bill
    renderStats() {
        const el = $('wsstats'); if (!el || !this.perf || !this.basePerf) return;
        const a = this.basePerf, b = this.perf;
        const cell = (label, va, vb, unit, better, dec = 0) => {
            const f = (v) => (dec ? v.toFixed(dec) : Math.round(v));
            const d = vb - va, cls = Math.abs(d) < (dec ? 0.05 : 0.5) ? '' : (better === 'up' ? d > 0 : d < 0) ? 'up' : 'dn';
            return `<div><span>${label}</span><b class="${cls}">${f(vb)}${unit}</b><span>${Math.abs(d) < (dec ? 0.05 : 0.5) ? 'no change' : `was ${f(va)}`}</span></div>`;
        };
        el.innerHTML = cell('Power', a.hp, b.hp, ' hp', 'up') + cell('Torque', a.nm, b.nm, ' Nm', 'up') + cell('Weight', a.kg, b.kg, ' kg', 'dn') + cell('0-100 km/h', a.z100, b.z100, ' s', 'dn', 2) + cell('0-60 mph', a.z60, b.z60, ' s', 'dn', 2) + cell('Quarter mile', a.qm, b.qm, ' s', 'dn', 2)
            + cell('Top speed', a.top, b.top, ' km/h', 'up') + cell('60-0 mph', a.b60, b.b60, ' ft', 'dn') + cell('Cornering', a.latG, b.latG, ' g', 'up', 2) + cell('MPG town', a.mpgCity, b.mpgCity, '', 'up') + cell('MPG highway', a.mpgHwy, b.mpgHwy, '', 'up') + cell('Reliability', a.reliability, b.reliability, '/100', 'up');
        const bill = this.bill();
        const btn = $('wsbuy');
        if (btn) { btn.textContent = bill.total ? `Buy ${cash(bill.total)}` : 'Nothing to buy'; btn.classList.toggle('cant', bill.total > this.game.money); }
    }

    // what the changes cost: each part that differs from what the car has (taking a part off is free)
    // (round 31: 2026 dollars, prices.js: the parts are converted in carbuild.js; the labour lines here x 'tuning')
    bill() {
        const a = this.base, b = this.draft, out = [];
        if (!a || !b) return { items: out, total: 0 };
        const ea = a.engine ? encodeDesign(a.engine) : '', eb = b.engine ? encodeDesign(b.engine) : '';
        if (ea !== eb && b.engine) out.push([`Engine: ${b.engine.name || nameOf(b.engine)}`, enginePrice(b.engine)]);
        for (const cat of Object.keys(PARTS)) if (a[cat] !== b[cat]) { const o = PARTS[cat].opts.find((x) => x[0] === b[cat]); if (o) out.push([`${PARTS[cat].name}: ${o[1]}`, o[2]]); }
        for (const w of b.weight || []) if (!(a.weight || []).includes(w)) { const o = WEIGHT.find((x) => x[0] === w); if (o) out.push([o[1], o[2]]); }
        for (const [id, name, pr] of AERO) if (b[id] && !a[id]) out.push([name, pr]);
        if (JSON.stringify(a.ratios) !== JSON.stringify(b.ratios) || a.final !== b.final) out.push(['Gear ratios and final drive', usd('tuning', 1500)]);
        if (a.ride !== b.ride || a.camber !== b.camber || a.toe !== b.toe || a.dampers !== b.dampers || a.arbF !== b.arbF || a.arbR !== b.arbR) out.push(['Suspension setup (ride height, alignment, dampers, bars)', usd('tuning', 900)]);
        if (a.width !== b.width || a.profile !== b.profile || a.rimSize !== b.rimSize) out.push(['Tyre size', usd('tuning', 400 + 250 * Math.abs(b.width || 0) + 300 * Math.max(0, b.rimSize || 0))]);
        if ((b.nosShot || 0) > (a.nosShot || 0)) out.push([`Nitrous jets (${b.nosShot} hp shot)`, usd('tuning', 900 + b.nosShot * 6)]);
        if (a.limiter !== b.limiter || a.tc !== b.tc || a.abs !== b.abs) out.push(['ECU and aids coding', usd('tuning', 300)]);
        return { items: out, total: out.reduce((s, x) => s + x[1], 0) };
    }

    // ------------------------------------------------------------------ pages
    opt(key, id, label, price, on, extra = '') { return `<button data-w="part" data-k="${key}" data-v="${esc(id)}" class="${on ? 'on' : ''}" ${extra}>${esc(label)}${price ? ` <small>${cash(price)}</small>` : ''}</button>`; }
    partGroup(cat) {
        const P = PARTS[cat];
        return `<div class="group"><h3>${P.name}</h3><div class="opts">${P.opts.map((o) => this.opt(cat, o[0], o[1], o[2], this.draft[cat] === o[0])).join('')}</div></div>`;
    }
    slider(key, label, min, max, step, val, fmt) {
        return `<label>${label}</label><input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${val}"><span id="wsv-${key.replace(/\W/g, '_')}">${fmt(val)}</span>`;
    }

    pageEngine() {
        const d = this.designD, r = this.designRes;
        const ex = EXAMPLES.map((e) => `<button data-w="ex" data-v="${esc(e)}">${esc(e)}</button>`).join('');
        const installed = this.draft.engine && encodeDesign(this.draft.engine) === encodeDesign(d);
        const rel = r.reliability;
        let h = `<div class="group"><h3>Type the engine you want</h3>
            <textarea id="wsprompt" placeholder="e.g. 10-rotor engine with 2 superchargers and 4 turbos">${esc(this.prompt || '')}</textarea>
            <div class="opts" style="margin-top:0.35rem"><button data-w="design" class="primary">Design it</button>${ex}</div>
            <p class="small" style="margin:0.35rem 0 0;font-size:0.75rem;opacity:0.8">The garage's engine designer runs on this computer (no internet): it reads layouts (inline, V, flat, W, rotary, radial, electric, hybrid), cylinders or rotors, litres, turbos and superchargers, fuel, rev limit, horsepower, nitrous.</p></div>`;
        h += `<div class="group"><h3>${esc(r.name)}${d.stock ? ' (the car\'s own engine)' : ''}</h3>`;
        if (this.understood && this.understood.length) h += `<div class="chips">Understood: ${this.understood.map((u) => `<span class="chip">${esc(u)}</span>`).join('')}</div>`;
        h += `<div class="big"><span>Power <b>${r.hp} hp</b> at ${r.peakPowerRpm} rpm</span><span>Torque <b>${r.nm} Nm</b> at ${r.peakTorqueRpm} rpm</span>${r.boostMax ? `<span>Boost <b>${r.boostMax} bar</b>${r.spoolRpm ? ` from ${r.spoolRpm} rpm` : ''}</span>` : ''}<span>Rev limit <b>${r.redline}</b></span><span>Engine weight <b>${r.mass} kg</b></span>${r.bsfcMin ? `<span>Best fuel use <b>${r.bsfcMin} g/kWh</b></span>` : ''}${d.nitrous ? `<span>With nitrous <b>${r.nosHp} hp</b></span>` : ''}<span>Size <b>${r.dims.L} x ${r.dims.W} x ${r.dims.H} m</b></span></div>`;
        h += `<div style="display:flex;align-items:center;gap:0.5rem;font-size:0.8rem;margin:0.35rem 0">Reliability ${rel}/100 <div class="bar" style="flex:1"><i style="width:${rel}%"></i></div></div>`;
        h += `<canvas class="chart" id="wschart" width="640" height="220"></canvas>`;
        const notes = [...(this.designNotes || []), ...(r.tradeoffs || [])];
        if (notes.length) h += `<ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`;
        h += `<div class="opts" style="margin-top:0.4rem"><button data-w="install" class="${installed ? 'on' : 'primary'}">${installed ? 'Fitted to this car (buy to keep)' : `Fit to this car (${cash(enginePrice(d))})`}</button><button data-w="stockeng">Back to the factory engine</button><button data-w="stand">Look at it on the engine stand</button><button data-w="tab" data-v="tune">Auto-tune it</button></div></div>`;
        // the knobs
        const sel = (k, opts, v) => `<select data-k="${k}">${opts.map(([id, n]) => `<option value="${esc(id)}" ${String(v) === String(id) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
        h += '<div class="group"><h3>Change it by hand</h3><div class="sl">';
        h += `<label>Layout</label>${sel('e.layout', Object.entries(LAYOUTS), d.layout)}<span></span>`;
        if (d.layout === 'electric') {
            h += this.slider('e.motors', 'Motors', 1, 6, 1, d.motors || 1, (v) => v);
            h += this.slider('e.motorKW', 'Each motor (kW)', 30, 700, 10, d.motorKW || 200, (v) => `${v} kW`);
            h += this.slider('e.battery', 'Battery (kWh)', 10, 250, 5, d.battery || 80, (v) => `${v} kWh`);
        } else {
            h += this.slider('e.cyl', d.layout === 'rotary' ? 'Rotors' : 'Cylinders', 1, d.layout === 'rotary' ? 12 : 24, 1, d.cyl, (v) => v);
            h += this.slider('e.disp', 'Displacement (litres)', 0.3, 30, 0.1, d.disp, (v) => `${(+v).toFixed(1)} L`);
            h += `<label>Fuel</label>${sel('e.fuel', Object.entries(FUELS).filter(([k]) => k !== 'electric').map(([k, f]) => [k, f.name]), d.fuel)}<span></span>`;
            h += this.slider('e.turbos', 'Turbos', 0, 8, 1, d.turbos, (v) => v);
            h += `<label>Turbo size</label>${sel('e.turboSize', Object.entries(TURBO).map(([k, t]) => [k, t.name]), d.turboSize)}<span></span>`;
            h += this.slider('e.blowers', 'Superchargers', 0, 4, 1, d.blowers, (v) => v);
            h += `<label>Supercharger type</label>${sel('e.blowerType', Object.entries(BLOWER).map(([k, t]) => [k, t.name]), d.blowerType)}<span></span>`;
            h += `<label>Intercooler</label>${sel('e.intercooler', [['1', 'Yes'], ['0', 'No']], d.intercooler ? '1' : '0')}<span></span>`;
            h += this.slider('e.boost', 'Boost (bar)', 0, 4.5, 0.05, d.boost, (v) => `${(+v).toFixed(2)} bar`);
            h += this.slider('e.redline', 'Rev limit (rpm)', 2000, 20000, 100, r.redline, (v) => `${v} rpm`);
            h += this.slider('e.cam', 'Cams (low end ... top end)', 0, 1, 0.05, d.cam, (v) => (+v).toFixed(2));
            h += this.slider('e.timing', 'Ignition timing (retard ... advance)', -1, 1, 0.05, d.timing, (v) => (+v).toFixed(2));
            h += this.slider('e.lambda', 'Mixture (rich ... lean, lambda)', d.fuel === 'diesel' ? 1.2 : 0.75, d.fuel === 'diesel' ? 2 : 1.05, 0.01, d.lambda, (v) => (+v).toFixed(2));
            h += `<label>Cooling</label>${sel('e.cooling', [['water', 'Water'], ['air', 'Air']], d.cooling)}<span></span>`;
            h += `<label>Hybrid motor</label>${sel('e.hybrid', [['0', 'None'], ['1', 'Yes (60 kW)']], d.hybrid ? '1' : '0')}<span></span>`;
        }
        h += this.slider('e.nitrous', 'Nitrous shot (hp)', 0, 500, 25, d.nitrous || 0, (v) => `${v} hp`);
        h += '</div></div>';
        return h;
    }

    pageTune() {
        const T = this.tuner, money = this.game.money;
        let h = '<div class="group"><h3>What should it be tuned for?</h3><div class="opts">';
        for (const [k, n] of Object.entries(TUNE_GOALS)) h += `<button data-w="goal" data-v="${k}" class="${(this.goal || 'balanced') === k ? 'on' : ''}">${n}</button>`;
        h += '</div></div><div class="group"><h3>Who does the tuning?</h3><div class="opts">';
        for (const n of [0, 1, 2, 3]) {
            const c = tuneCost(n);
            h += `<button data-w="team" data-v="${n}" class="${(this.teamN || 0) === n ? 'on' : ''} ${c > money ? 'cant' : ''}">${n ? `The team: ${n} mechanic${n > 1 ? 's' : ''} <small>${cash(c)}, ${tuneHours(n)} h</small>` : `By itself on the laptop <small>free, ${tuneHours(0)} h</small>`}</button>`;
        }
        h += `</div><p style="font-size:0.78rem;margin:0.35rem 0 0">The tuner tries boost, ignition timing, mixture, cams, rev limit, gear spread and final drive, one at a time, and keeps what helps. The team works faster, tries more, and finishes with a dyno calibration (a little more power and efficiency, and reliability).</p>`;
        h += `<div class="opts" style="margin-top:0.4rem"><button data-w="tune" class="primary" ${T && !T.done ? 'disabled' : ''}>${T && !T.done ? 'Tuning ...' : 'Start tuning'}</button>${T && !T.done ? '<button data-w="tunestop">Stop</button>' : ''}</div></div>`;
        h += '<div class="group" id="wstunelive">' + this.tuneLiveHtml() + '</div>';
        h += `<canvas class="chart" id="wschart" width="640" height="220"></canvas>`;
        return h;
    }
    tuneLiveHtml() {
        const T = this.tuner;
        if (!T) return '<h3>Results</h3><p style="font-size:0.8rem">Not tuned yet.</p>';
        const pct = Math.round(Math.min(1, T.i / T.n) * 100);
        const b = T.before, a = T.done ? T.after : T.bestEval.perf, c = T.current || a;
        const row = (n, x, y, u, d = 0) => `<tr><td>${n}</td><td>${d ? x.toFixed(d) : x}${u}</td><td><b>${d ? y.toFixed(d) : y}${u}</b></td></tr>`;
        let h = `<h3>${T.done ? 'Tuned' : `Tuning (${this.tuneTeam ? `the team of ${this.tuneTeam}` : 'by itself'}): try ${T.i} of about ${T.n}`}</h3><div class="bar"><i style="width:${T.done ? 100 : pct}%"></i></div>`;
        h += `<table style="margin-top:0.35rem"><tr><th></th><th>Before</th><th>${T.done ? 'After' : 'Best so far'}</th></tr>${row('Power', b.hp, a.hp, ' hp')}${row('0-100 km/h', b.z100, a.z100, ' s', 2)}${row('Quarter mile', b.qm, a.qm, ' s', 2)}${row('Top speed', b.top, a.top, ' km/h')}${row('MPG (combined)', b.mpg, a.mpg, '')}${row('Reliability', b.reliability, a.reliability, '/100')}</table>`;
        if (!T.done) h += `<p style="font-size:0.75rem;margin:0.3rem 0 0;opacity:0.8">Now trying: ${c.hp} hp, 0-100 ${c.z100} s, ${c.top} km/h</p>`;
        else { const e = T.best.engine; h += `<p style="font-size:0.78rem;margin:0.3rem 0 0">Settings: ${e.boost ? `boost ${e.boost} bar, ` : ''}timing ${e.timing}, mixture ${e.lambda}, cams ${e.cam}, rev limit ${computeEngine(e).redline} rpm, final drive ${T.bestEval.spec.final}. Applied to the car: buy to keep it.</p>`; }
        return h;
    }
    renderTuneLive() { const el = $('wstunelive'); if (el && this.tab === 'tune') el.innerHTML = this.tuneLiveHtml(); this.renderStats(); if (this.tab === 'tune') this.drawCharts(); }

    pageDrive() {
        const b = this.draft, spec = this.state.car.spec;
        let h = this.partGroup('trans');
        h += '<div class="group"><h3>Gear ratios and final drive</h3><div class="sl">';
        spec.gears.forEach((r, i) => { h += this.slider(`ratio.${i}`, `Gear ${i + 1}`, 0.4, 5.5, 0.01, r, (v) => (+v).toFixed(2)); });
        h += this.slider('final', 'Final drive (0 = auto)', 0, 7, 0.05, b.final || 0, (v) => (+v ? (+v).toFixed(2) : `auto (${spec.final.toFixed(2)})`));
        h += `</div><div class="opts" style="margin-top:0.35rem"><button data-w="ratiosreset">Gearbox's own ratios</button></div><p style="font-size:0.75rem;margin:0.3rem 0 0;opacity:0.8">Shorter (higher numbers): quicker off the line, lower top speed. Taller: the opposite. "Auto" sets the final drive so the car tops out near peak power.</p></div>`;
        h += this.partGroup('diff') + this.partGroup('drive');
        return h;
    }
    pageChassis() {
        const b = this.draft;
        let h = this.partGroup('springs');
        h += '<div class="group"><h3>Setup (the car is up on the lift)</h3><div class="sl">';
        h += this.slider('dampers', 'Dampers (soft ... firm)', 0.2, 0.8, 0.01, b.dampers, (v) => (+v).toFixed(2));
        h += this.slider('ride', 'Ride height (cm)', -8, 15, 0.5, b.ride, (v) => `${+v > 0 ? '+' : ''}${(+v).toFixed(1)} cm`);
        h += this.slider('camber', 'Camber (degrees)', -5, 0, 0.1, b.camber, (v) => `${(+v).toFixed(1)}°`);
        h += this.slider('toe', 'Toe (in ... out)', -0.5, 0.5, 0.05, b.toe, (v) => `${(+v).toFixed(2)}°`);
        h += this.slider('arbF', 'Front anti-roll bar', 0.2, 2, 0.05, b.arbF, (v) => `x${(+v).toFixed(2)}`);
        h += this.slider('arbR', 'Rear anti-roll bar', 0.2, 2, 0.05, b.arbR, (v) => `x${(+v).toFixed(2)}`);
        h += '</div><p style="font-size:0.75rem;margin:0.3rem 0 0;opacity:0.8">Lower: less drag and a lower centre of mass, but it scrapes. Camber to about -2.5° grips better in corners. A stiffer rear bar turns the car in (oversteer), a stiffer front one makes it push wide (understeer).</p></div>';
        h += this.partGroup('brakes');
        h += `<div class="group"><h3>Anti-lock brakes</h3><div class="opts">${this.opt('abs', '1', 'On', 0, b.abs !== false)}${this.opt('abs', '0', 'Off (for drifting and stunts)', 0, b.abs === false)}</div></div>`;
        return h;
    }
    pageTyres() {
        const b = this.draft;
        let h = this.partGroup('compound');
        h += '<div class="group"><h3>Tyre and wheel size</h3><div class="sl">';
        h += this.slider('width', 'Tyre width (steps of 10 mm)', -2, 3, 1, b.width, (v) => `${+v > 0 ? '+' : ''}${v * 10} mm`);
        h += this.slider('profile', 'Sidewall (low ... tall)', -2, 2, 1, b.profile, (v) => ['very low', 'low', 'factory', 'tall', 'very tall'][+v + 2]);
        h += this.slider('rimSize', 'Wheel size (inches)', -1, 3, 1, b.rimSize, (v) => `${+v > 0 ? '+' : ''}${v}"`);
        h += '</div></div>' + this.partGroup('rimMat');
        h += '<div class="group"><h3>Rim design, rim colour, tint</h3><div class="opts"><button data-w="body">Open the body shop (wheels, paint, kits, lights, interior)</button></div></div>';
        return h;
    }
    pageAero() {
        const b = this.draft;
        let h = '<div class="group"><h3>Weight reduction</h3><div class="opts">';
        for (const [id, n, p, kg] of WEIGHT) h += `<button data-w="weight" data-v="${id}" class="${(b.weight || []).includes(id) ? 'on' : ''}">${esc(n)} <small>-${kg} kg${p ? `, ${cash(p)}` : ''}</small></button>`;
        h += '</div></div><div class="group"><h3>Aerodynamics</h3><div class="opts">';
        for (const [id, n, p] of AERO) h += `<button data-w="aero" data-v="${id}" class="${b[id] ? 'on' : ''}">${esc(n)} <small>${cash(p)}</small></button>`;
        h += '</div></div>' + this.partGroup('wing');
        h += '<p style="font-size:0.75rem;opacity:0.8">Downforce presses the tyres into the road: more grip in fast corners, more drag on the straight. The body shop\'s splitters, diffusers, spoilers and arch flares count as aero too.</p>';
        return h;
    }
    pageExtras() {
        const b = this.draft;
        let h = this.partGroup('exhaust') + this.partGroup('cooling');
        h += '<div class="group"><h3>Nitrous</h3><div class="sl">' + this.slider('nosShot', 'Shot (extra hp while it flows)', 0, 500, 25, b.nosShot || 0, (v) => `${v} hp`) + '</div><p style="font-size:0.75rem;margin:0.3rem 0 0;opacity:0.8">Hold Shift (gamepad: L3) with the throttle down. A big shot is hard on the pistons.</p></div>';
        h += `<div class="group"><h3>ECU</h3><div class="opts">${this.opt('limiter', '1', 'Speed limiter on', 0, b.limiter !== false)}${this.opt('limiter', '0', 'Speed limiter off', 0, b.limiter === false)}${this.opt('tc', '1', 'Traction control on', 0, b.tc !== false)}${this.opt('tc', '0', 'Traction control off', 0, b.tc === false)}</div></div>`;
        return h;
    }
    pageDyno() {
        const D = this.state.dyno;
        let h = `<div class="group"><h3>Rolling road (dyno)</h3><p style="font-size:0.8rem;margin:0 0 0.35rem">The car is strapped down on the drums and run through the revs in one gear at full throttle. The chart shows power and torque at the wheels, as the dyno measures them, and the engine's own figures.</p><div class="opts"><button data-w="dyno" class="primary" ${D && !D.done ? 'disabled' : ''}>${D && !D.done ? 'Running ...' : 'Run the dyno'}</button></div>`;
        h += `<canvas class="chart" id="wschart" width="640" height="220"></canvas>`;
        if (D && D.done) h += `<div class="big" style="margin-top:0.35rem"><span>At the wheels <b>${Math.round(D.peakW / 745.7)} whp</b></span><span>At the crankshaft <b>${Math.round(D.peakW / D.eta / 745.7)} hp</b></span><span>Torque at the wheels' rpm <b>${Math.round(D.peakT)} Nm</b></span><span>Drivetrain loss <b>${Math.round((1 - D.eta) * 100)} %</b></span></div>`;
        h += '</div>';
        h += `<div class="group"><h3>Test drive</h3><p style="font-size:0.8rem;margin:0 0 0.35rem">Take the car out with the parts as they are now for two minutes, without paying. Drive back in to buy them; if the time runs out the car goes back to how it was.</p><div class="opts"><button data-w="test">Test drive (2 minutes)</button></div></div>`;
        return h;
    }
    pageSaves() {
        const list = this.savedList();
        let h = '<div class="group"><h3>Save the engine on the designer</h3><div class="opts" style="flex-wrap:nowrap"><input type="text" id="wsname" maxlength="40" placeholder="A name" value="' + esc(this.designD.name || '') + '"><button data-w="save" class="primary">Save</button></div>';
        h += `<p style="font-size:0.78rem;margin:0.35rem 0 0">Share code: <span class="code">${esc(encodeDesign(this.designD))}</span> <button data-w="copy">Copy</button></p></div>`;
        h += '<div class="group"><h3>Paste a code from a friend</h3><div class="opts" style="flex-wrap:nowrap"><input type="text" id="wscode" maxlength="120" placeholder="SBS1-..."><button data-w="import">Load</button></div></div>';
        h += '<div class="group"><h3>Your saved engines (fit any of them to any car)</h3>';
        if (!list.length) h += '<p style="font-size:0.8rem">None yet.</p>';
        else h += '<table>' + list.map((e, i) => { const d = decodeDesign(e.code), r = d ? computeEngine(d) : null; return `<tr><td>${esc(e.name)}</td><td>${r ? `${r.hp} hp, ${r.mass} kg` : '?'}</td><td><button data-w="load" data-v="${i}">To the designer</button> <button data-w="fit" data-v="${i}">Fit to this car</button> <button data-w="del" data-v="${i}">Delete</button></td></tr>`; }).join('') + '</table>';
        h += '</div>';
        return h;
    }
    savedList() { const p = this.game.progress; if (!Array.isArray(p.engines)) p.engines = []; return p.engines; }

    // the chart: torque and power over the revs (the designer, the tuner's best, the dyno's run)
    drawCharts() {
        const c = $('wschart'); if (!c || !c.getContext) return;
        const x = c.getContext('2d'), W = c.width, H = c.height;
        x.clearRect(0, 0, W, H);
        let curve, label, dyn = null;
        if (this.tab === 'dyno' && this.state.dyno) { dyn = this.state.dyno; curve = dyn.pts; label = 'Dyno: at the wheels'; }
        else if (this.tab === 'tune' && this.tuner) { curve = this.tuner.bestEval.info.engine.curve; label = 'Tuned engine'; }
        else { curve = this.designRes.curve; label = this.designRes.name; }
        if (!curve || curve.length < 2) { x.fillStyle = '#fff'; x.font = '14px sans-serif'; x.fillText('Run the dyno to draw the chart', 20, 30); return; }
        const L = 46, R = 50, T = 18, B = 26;
        const maxR = dyn ? dyn.red : curve[curve.length - 1].rpm;
        const maxT = Math.max(...curve.map((p) => p.tq)) * 1.15 || 1, maxP = Math.max(...curve.map((p) => p.kw)) * 1.15 || 1;
        const X = (rpm) => L + (W - L - R) * rpm / maxR, YT = (t) => H - B - (H - B - T) * t / maxT, YP = (p) => H - B - (H - B - T) * p / maxP;
        x.strokeStyle = 'rgba(255,255,255,0.15)'; x.lineWidth = 1; x.font = '11px sans-serif'; x.fillStyle = 'rgba(255,255,255,0.75)';
        for (let r = 0; r <= maxR; r += maxR > 12000 ? 2000 : 1000) { x.beginPath(); x.moveTo(X(r), T); x.lineTo(X(r), H - B); x.stroke(); x.fillText(String(r / 1000) + 'k', X(r) - 6, H - 8); }
        x.fillText('rpm', W - R + 6, H - 8);
        const line = (key, Y, col) => { x.strokeStyle = col; x.lineWidth = 2.5; x.beginPath(); curve.forEach((p, i) => { const px = X(p.rpm), py = Y(p[key]); if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke(); };
        line('tq', YT, '#00abeb'); line('kw', YP, '#ffc837');
        if (!dyn && curve[0].boost !== undefined && Math.max(...curve.map((p) => p.boost)) > 0.05) { const mb = Math.max(...curve.map((p) => p.boost)) * 1.2; x.setLineDash([4, 4]); x.strokeStyle = '#ff6a6a'; x.lineWidth = 1.5; x.beginPath(); curve.forEach((p, i) => { const px = X(p.rpm), py = H - B - (H - B - T) * p.boost / mb * 0.5; if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke(); x.setLineDash([]); x.fillStyle = '#ff6a6a'; x.fillText(`boost (max ${mb / 1.2 | 0 ? (mb / 1.2).toFixed(1) : (mb / 1.2).toFixed(2)} bar)`, L + 6, H - B - 6); }
        x.fillStyle = '#00abeb'; x.fillText(`torque (Nm, max ${Math.round(maxT / 1.15)})`, L + 6, T + 2);
        x.fillStyle = '#ffc837'; x.fillText(`power (kW, max ${Math.round(maxP / 1.15)} = ${Math.round(maxP / 1.15 / 0.7457)} hp)`, L + 190, T + 2);
        x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillText(label.slice(0, 60), L + 6, T + 16);
    }

    // ------------------------------------------------------------------ what the buttons do
    act(ds, el) {
        const g = this.game, S = this.state;
        if (!S || this.fadeBusy) return;
        const w = ds.w, v = ds.v;
        if (g.audio) g.audio.click();
        if (w === 'tab') { this.tab = v; if (v === 'engine' || v === 'tune') this.view = 'bay'; else if (LIFT_TABS.has(v)) this.view = 'under'; else if (v === 'dyno') this.view = 'side'; else this.view = 'orbit'; this.render(); return; }
        if (w === 'out') return this.leave();
        if (w === 'buy') return this.buy();
        if (w === 'reset') { this.draft = JSON.parse(JSON.stringify(this.base)); this.designD = this.draft.engine ? { ...this.draft.engine } : stockEngine(S.car.kind, SPECS[S.car.kind]).design; this.designRes = computeEngine(this.designD); this.designNotes = []; this.understood = []; this.tuner = null; this.applyDraft(); this.render(); return; }
        if (w === 'body') return this.openBody();
        if (w === 'desk') return this.openDesk();
        if (w === 'ex') { this.prompt = v; const ta = $('wsprompt'); if (ta) ta.value = v; return this.design(v); }
        if (w === 'design') { const ta = $('wsprompt'); this.prompt = ta ? ta.value : ''; return this.design(this.prompt); }
        if (w === 'install') { this.view = 'bay'; this.draft.engine = { ...this.designD, stock: false }; this.tuner = null; this.applyDraft(); this.render(); g.ui.message(`${this.designRes.name} fitted (buy to keep it)`, 2.5); return; }
        if (w === 'stockeng') { this.draft.engine = null; this.designD = stockEngine(S.car.kind, SPECS[S.car.kind]).design; this.designRes = computeEngine(this.designD); this.designNotes = []; this.understood = []; this.applyDraft(); this.render(); return; }
        if (w === 'stand') { this.view = 'stand'; return; }
        if (w === 'part') {
            const k = ds.k;
            if (k === 'abs' || k === 'limiter' || k === 'tc') this.draft[k] = v === '1';
            else { this.draft[k] = v; if (k === 'trans') this.draft.ratios = null; }
            this.applyDraft(); this.render(); return;
        }
        if (w === 'weight') { const a = this.draft.weight || (this.draft.weight = []); const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); this.applyDraft(); this.render(); return; }
        if (w === 'aero') { this.draft[v] = !this.draft[v]; this.applyDraft(); this.render(); return; }
        if (w === 'ratiosreset') { this.draft.ratios = null; this.draft.final = 0; this.applyDraft(); this.render(); return; }
        if (w === 'goal') { this.goal = v; this.render(); return; }
        if (w === 'team') { this.teamN = Number(v); this.render(); return; }
        if (w === 'tune') return this.startTune();
        if (w === 'tunestop') { if (this.tuner) { this.tuner.finish(); this.tuneDone(); } return; }
        if (w === 'dyno') return this.startDyno();
        if (w === 'test') return this.startTest();
        if (w === 'save') { const n = ($('wsname') && $('wsname').value.trim()) || this.designRes.name; const list = this.savedList(); const d = { ...this.designD, name: n.replace(/[<>&"]/g, '').slice(0, 40) }; this.designD = d; list.unshift({ name: d.name, code: encodeDesign(d) }); if (list.length > 40) list.length = 40; g.autosaveSoon('engine'); g.ui.message(`Saved: ${d.name}`, 2); this.render(); return; }
        if (w === 'copy') { const code = encodeDesign(this.designD); try { navigator.clipboard.writeText(code); g.ui.message('Code copied', 1.5); } catch (e) { g.ui.message(code, 6); } return; }
        if (w === 'import') { const raw = ($('wscode') && $('wscode').value) || ''; const d = decodeDesign(raw); if (!d) { g.ui.message('That code is not right: check it and try again', 3); if (g.audio) g.audio.beep(3); return; } this.setDesign(d, [], ['a shared code']); this.tab = 'engine'; this.render(); return; }
        if (w === 'load' || w === 'fit' || w === 'del') {
            const list = this.savedList(), e = list[Number(v)]; if (!e) return;
            if (w === 'del') { list.splice(Number(v), 1); g.autosaveSoon('engine'); this.render(); return; }
            const d = decodeDesign(e.code); if (!d) return; d.name = e.name;
            this.setDesign(d, [], [`saved: ${e.name}`]);
            if (w === 'fit') { this.draft.engine = { ...d }; this.applyDraft(); }
            this.render(); return;
        }
    }

    onInput(t, final) {
        if (!t || !t.dataset || !t.dataset.k || !this.state) return;
        const k = t.dataset.k, raw = t.value;
        const show = $(`wsv-${k.replace(/\W/g, '_')}`);
        if (k.startsWith('e.')) {
            const f = k.slice(2), d = { ...this.designD };
            if (f === 'layout') { d.layout = raw; if (raw === 'electric') { d.fuel = 'electric'; d.motors = d.motors || 2; d.motorKW = d.motorKW || 220; d.battery = d.battery || 85; d.redline = 16000; } else { if (d.fuel === 'electric') d.fuel = 'petrol'; if (raw === 'rotary') { d.cyl = Math.min(d.cyl, 12); } if (d.redline === 16000) d.redline = 0; } }
            else if (f === 'fuel' || f === 'turboSize' || f === 'blowerType' || f === 'cooling') d[f] = raw;
            else if (f === 'intercooler' || f === 'hybrid') { d[f] = raw === '1'; if (f === 'hybrid' && d.hybrid) { d.motorKW = d.motorKW || 60; d.battery = d.battery || 4; } }
            else d[f] = Number(raw);
            if (f === 'redline') d.redline = Number(raw);
            if ((f === 'turbos' || f === 'blowers') && Number(raw) > 0 && !d.boost) d.boost = 0.8;
            d.stock = false;
            d.name = nameOf(d);
            this.designD = d; this.designRes = computeEngine(d);
            if (show) show.textContent = t.type === 'range' ? (f === 'disp' ? `${(+raw).toFixed(1)} L` : f === 'boost' ? `${(+raw).toFixed(2)} bar` : raw) : '';
            // a fitted engine follows the knobs
            if (this.draft.engine && !this.draft.engine.stock) { this.draft.engine = { ...d }; this.change(); }
            if (final || t.tagName === 'SELECT') this.render(); else { this.drawCharts(); }
            return;
        }
        if (k.startsWith('ratio.')) {
            const i = Number(k.slice(6)), g0 = this.state.car.spec.gears.slice();
            g0[i] = Number(raw); this.draft.ratios = g0.map((r) => Math.round(r * 100) / 100);
            if (show) show.textContent = (+raw).toFixed(2);
        } else if (k in this.draft) {
            this.draft[k] = Number(raw);
            if (show) show.textContent = k === 'final' ? (+raw ? (+raw).toFixed(2) : 'auto') : raw;
        }
        this.change();
        if (final) setTimeout(() => this.render(), 150);
    }

    // the preloaded requests (enginelib.js): the core set every edition carries; a fuller set can be handed in (setLibrary)
    library() { return this.lib || (this.lib = makeLibrary(ENGINE_LIBRARY_CORE)); }
    setLibrary(data) { try { this.lib = makeLibrary(data); return true; } catch (e) { return false; } }

    design(text) {
        const S = this.state, g = this.game;
        const ctx = { kind: S.car.kind, spec: SPECS[S.car.kind] };
        // offline at once: the parser, helped by the library (typos, slang, vague requests)
        let r;
        try { r = understand(text, this.library(), ctx); } catch (e) { r = parsePrompt(text, ctx); }
        if (r.corrected) r.understood = [...r.understood, `read as "${r.corrected}"`];
        this.applyDesign(r.design, r.notes, r.understood);
        // online, if the owner has set it up: a better reading of free wording; the numbers are still the game's own
        const ask = this.asked = (this.asked || 0) + 1;
        const car = { kind: S.car.kind, hp: Math.round(S.car.spec.power / 745.7), kg: Math.round(S.car.spec.mass), drive: S.car.spec.drive };
        askOnline(text, car, g.settings).then((o) => {
            if (!o || ask !== this.asked || this.state !== S) return;
            this.applyDesign(o.design, [o.explanation, ...o.notes].filter(Boolean), [...(r.understood || []), 'online designer']);
        }, () => { /* the offline answer stands */ });
    }
    applyDesign(design, notes, understood) {
        const r = { design, notes, understood };
        this.setDesign(r.design, r.notes, r.understood);
        // fitted at once, as a try-on
        this.draft.engine = { ...r.design, stock: false };
        this.tuner = null;
        this.applyDraft();
        this.render();
        this.view = 'stand'; this.camT = 0;      // (the new engine on the stand; "Fit" or a tab looks at the car again)
    }
    setDesign(d, notes, understood) {
        this.designD = d; this.designRes = computeEngine(d); this.designNotes = notes || []; this.understood = understood || [];
        this.buildStand();
    }

    // ------------------------------------------------------------------ engine models: on the stand, in the bay
    buildStand() {
        if (!this.hall) return;
        if (this.standMesh) { this.hall.remove(this.standMesh); this.standMesh.geometry.dispose(); }
        const m = buildEngineMesh(this.designD, this.designRes, MINI ? 1 : 0);
        const b = m.userData.box;
        const k = Math.min(1.3, 1.5 / Math.max(0.5, b.max.z - b.min.z));
        m.scale.setScalar(k);
        m.position.set(-5.5, 0.96 - b.min.y * k, 2.5);
        m.rotation.y = Math.PI / 2;
        this.hall.add(m);
        this.standMesh = m;
    }
    openBay(open) {
        const car = this.state.car;
        const rear = car.spec.layout === 'MR' || car.spec.layout === 'MA' || car.spec.layout === 'RR';
        setPartOpen(car, rear ? 'boot' : 'bonnet', open ? 1 : 0);
        if (this.bayMesh) { if (this.bayMesh.parent) this.bayMesh.parent.remove(this.bayMesh); this.bayMesh.geometry.dispose(); this.bayMesh = null; }
        if (!open) return;
        const d = this.draft.engine || stockEngine(car.kind, SPECS[car.kind]).design;
        const res = computeEngine(d);
        const m = buildEngineMesh(d, res, 1);
        // into the bay: across the car, under the bonnet (or the engine cover), as big as it is (a long engine sticks out)
        const p = car.parts && car.parts[rear ? 'boot' : 'bonnet'];
        let cz = (rear ? -1 : 1) * car.spec.L * 0.34, top = car.spec.H * 0.62, room = car.spec.L * 0.22;
        if (p && p.def && p.def.geometry) { p.def.geometry.computeBoundingBox(); const bb = p.def.geometry.boundingBox; cz = (bb.min.z + bb.max.z) / 2; top = bb.max.y; room = bb.max.z - bb.min.z; }
        const b = m.userData.box, len = b.max.z - b.min.z, wid = b.max.x - b.min.x;
        const k = Math.min(1, (car.spec.W - 0.25) / wid, room * 1.7 / len);
        m.scale.setScalar(k);
        m.rotation.y = rear ? Math.PI : 0;
        m.position.set(0, Math.max(car.spec.bottom + 0.05, top - 0.06 - (b.max.y - b.min.y) * k) - b.min.y * k, cz);
        car.body.add(m);
        this.bayMesh = m;
    }

    // ------------------------------------------------------------------ the team
    animTeam(dt) {
        const S = this.state; if (!this.team) return;
        const lifted = S.liftH > 1.2, tuning = this.tuner && !this.tuner.done, stand = this.view === 'stand';
        const spots = lifted ? [[-0.9, BAYZ + 1.6, 'up'], [0.9, BAYZ - 1.4, 'up'], [2.6, -2.2, 'idle']]
            : tuning ? [[3.0, -1.0, 'type'], [-1.4, BAYZ + 2.6, 'work'], [1.4, BAYZ + 2.6, 'work']]
                : stand ? [[-4.7, 3.4, 'work'], [-6.3, 3.4, 'watch'], [2.6, -2.2, 'idle']]
                : S.bonnet ? [[-1.3, BAYZ + 2.5, 'work'], [-4.7, 3.4, 'work'], [3.0, -1.0, 'type']]
                    : S.phase === 'dyno' ? [[2.4, BAYZ + 0.2, 'watch'], [3.0, -1.0, 'type'], [-2.6, BAYZ - 1.0, 'watch']]
                            : this.team.map((m) => [m.home[0], m.home[1], 'idle']);
        this.team.forEach((m, i) => {
            const [tx, tz, act] = spots[i];
            const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
            m.phase += dt * (d > 0.05 ? 7 : 2.4);
            let walk = 0;
            if (d > 0.05) { const st = Math.min(d, 1.5 * dt); m.x += dx / d * st; m.z += dz / d * st; m.face = Math.atan2(dx, dz); walk = 1; }
            else { const fx = (act === 'type' ? 3.4 : act === 'work' && Math.abs(m.x + 5.5) < 1.2 ? -5.5 : 0) - m.x, fz = (act === 'type' ? -1.3 : act === 'work' && Math.abs(m.x + 5.5) < 1.2 ? 2.5 : BAYZ) - m.z; m.face += (Math.atan2(fx, fz) - m.face) * Math.min(1, dt * 4); }
            m.grp.position.set(m.x, 0, m.z); m.grp.rotation.y = m.face;
            const sw = Math.sin(m.phase);
            m.legL.rotation.x = walk * sw * 0.6; m.legR.rotation.x = -walk * sw * 0.6;
            const reach = !walk && (act === 'up' ? 2.6 : act === 'work' ? 1.2 + 0.25 * Math.sin(m.phase * 2.2) : act === 'type' ? 1.1 : 0);
            m.armL.rotation.x = walk ? -sw * 0.5 : -(reach || 0) + (act === 'work' ? 0.25 * Math.sin(m.phase * 3) : 0);
            m.armR.rotation.x = walk ? sw * 0.5 : -(reach || 0) - (act === 'up' ? 0.3 * Math.sin(m.phase * 2.5) : act === 'type' ? 0.12 * Math.sin(m.phase * 8) : 0);
            m.grp.position.y = !walk && act === 'idle' ? 0.01 * Math.sin(m.phase) : 0;
        });
    }

    // ------------------------------------------------------------------ the camera
    camera(dt) {
        const g = this.game, S = this.state, cam = g.camera, H = this.hallPos, car = S.car;
        const c = car.group.position;
        let px, py, pz, lx, ly, lz;
        this.yaw += (this.drag ? 0 : dt * (S.phase === 'bay' && this.view === 'orbit' ? 0.12 : 0));
        const panel = !!(g.ui.current === 'workshop');
        if (S.phase === 'in' || S.phase === 'out') {
            // behind the car, inside the hall (the doorway is at the hall's front)
            px = H.x + 2.6; py = H.y + 2.4; pz = H.z + Math.max(-HD / 2 + 0.6, (c.z - H.z) - 5.5);
            if (S.phase === 'out') { px = H.x - 3; pz = H.z + BAYZ + 5.5; }
            lx = c.x; ly = c.y; lz = c.z;
        } else if (this.view === 'stand') {
            const a = this.yaw * 0.5 + 0.6;
            px = H.x - 5.5 + Math.sin(a) * 2.6; py = H.y + 1.9; pz = H.z + 2.5 - Math.cos(a) * 2.6; lx = H.x - 5.5; ly = H.y + 1.2; lz = H.z + 2.5;
        } else if (this.view === 'under' && S.liftH > 0.3) {
            px = c.x + Math.sin(this.yaw) * 5.2; py = H.y + 0.5; pz = c.z + Math.cos(this.yaw) * 5.2; lx = c.x; ly = c.y - 0.1; lz = c.z;
        } else if (this.view === 'bay') {
            const rear = car.spec.layout === 'MR' || car.spec.layout === 'MA' || car.spec.layout === 'RR';
            const f = rear ? -1 : 1;
            px = c.x + 2.4; py = c.y + 2.2; pz = c.z + f * (car.spec.L * 0.5 + 2.2); lx = c.x; ly = c.y + 0.2; lz = c.z + f * car.spec.L * 0.3;
        } else if (this.view === 'side' || S.phase === 'dyno') {
            px = c.x + 5.2; py = H.y + 1.5; pz = c.z - 1.5; lx = c.x; ly = c.y; lz = c.z;
        } else {
            const r = 6.4;
            px = c.x + Math.sin(this.yaw) * r; py = H.y + 2.9; pz = c.z + Math.cos(this.yaw) * r; lx = c.x; ly = c.y; lz = c.z;
        }
        // keep inside the hall
        px = clamp(px, H.x - HW / 2 + 0.4, H.x + HW / 2 - 0.4); pz = clamp(pz, H.z - HD / 2 + 0.4, H.z + HD / 2 - 0.4); py = clamp(py, H.y + 0.3, H.y + HH - 0.3);
        const k = this.camPos ? Math.min(1, dt * 3.5) : 1;
        if (!this.camPos) this.camPos = new THREE.Vector3(px, py, pz), this.camLook = new THREE.Vector3(lx, ly, lz);
        this.camPos.lerp(_v.set(px, py, pz), k); this.camLook.lerp(_w.set(lx, ly, lz), k);
        if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
        cam.up.set(0, 1, 0);
        cam.position.copy(this.camPos);
        cam.lookAt(this.camLook);
        // the screen covers the right of the picture: move the view so that the car is in the free part
        if (panel) { cam.updateMatrixWorld(); _v.set(1, 0, 0).applyQuaternion(cam.quaternion); cam.position.addScaledVector(_v, 1.6); }
        cam.updateMatrixWorld();
        // lamps on the car (the game's two spot lamps)
        const L = g.headLights;
        if (L) for (let i = 0; i < 2; i++) { const l = L[i]; l.position.set(H.x + (i ? 4 : -4), H.y + HH - 0.4, c.z + (i ? -3 : 3)); l.target.position.copy(c); l.target.updateMatrixWorld(); l.intensity = 40; l.angle = 0.75; l.distance = 30; }
    }

    // ------------------------------------------------------------------ the dyno
    startDyno() {
        const S = this.state;
        if (S.phase !== 'bay') return;
        S.phase = 'dyno'; this.view = 'side'; this.tab = 'dyno';
        const sp = S.car.spec;
        // the gear nearest one to one (where a dyno is run), the run from 1500 rpm to the limit
        let gi = 0, best = 9; sp.gears.forEach((r, i) => { if (Math.abs(r - 1) < best) { best = Math.abs(r - 1); gi = i; } });
        const eng = S.car.buildInfo ? S.car.buildInfo.engine : computeEngine(stockEngine(S.car.kind, SPECS[S.car.kind]).design);
        S.dyno = { t: 0, gi, red: sp.redline, from: sp.curve === 'e' ? 300 : Math.max(1500, (sp.idle || 800) * 1.6), pts: [], peakW: 0, peakT: 0, eta: sp.eta || 0.87, done: false, eng, dur: 7.5 };
        this.render();
    }
    dynoStep(dt) {
        const S = this.state, D = S.dyno, car = S.car, sp = car.spec;
        D.t += dt;
        const run = Math.min(1, D.t / D.dur);
        const rpm = D.from + (D.red - D.from) * run;
        const x = rpm / sp.redline;
        let tq;
        if (sp.tqTab) { const f = Math.min(1, x / 1.05) * (sp.tqTab.length - 1), i = Math.floor(f); tq = sp.torque * (i >= sp.tqTab.length - 1 ? sp.tqTab[sp.tqTab.length - 1] : sp.tqTab[i] + (sp.tqTab[i + 1] - sp.tqTab[i]) * (f - i)); }
        else { const c = D.eng.curve; let j = 1; while (j < c.length - 1 && c[j].rpm < rpm) j++; const a = c[j - 1], b = c[j], t = clamp((rpm - a.rpm) / Math.max(1, b.rpm - a.rpm), 0, 1); tq = (a.tq + (b.tq - a.tq) * t) * sp.torque / Math.max(1, D.eng.peakTorque); }
        tq = Math.min(tq, sp.power / Math.max(1, rpm * Math.PI / 30));
        const wheelP = tq * rpm * Math.PI / 30 * D.eta;
        if (!D.done) {
            if (!D.pts.length || rpm - D.pts[D.pts.length - 1].rpm > (D.red - D.from) / 40) D.pts.push({ rpm: Math.round(rpm), tq: tq * D.eta, kw: wheelP / 1000 });
            D.peakW = Math.max(D.peakW, wheelP); D.peakT = Math.max(D.peakT, tq * D.eta);
            car.rpm = rpm; car.load = 1; car.controls.throttle = 1;
            const v = rpm * Math.PI / 30 / (sp.gears[D.gi] * sp.final) * sp.wr;
            car.speedKmh = v * 3.6;
            for (let i = 0; i < 4; i++) { const w = car.wheels[i]; w.omega = v / sp.wr; }
            for (const d of this.drums) d.rotation.x -= v / 0.2 * dt;
            car.gear = D.gi + 1;
            if (Math.floor(D.t * 4) !== Math.floor((D.t - dt) * 4) && this.tab === 'dyno') this.drawCharts();
            if (run >= 1) { D.done = true; D.coast = 0; this.render(); }
        } else {
            D.coast += dt;
            car.rpm += ((sp.idle || 800) - car.rpm) * Math.min(1, dt * 2); car.load = 0; car.controls.throttle = 0;
            for (const w of car.wheels) w.omega *= Math.exp(-dt * 1.5);
            for (const d of this.drums) d.rotation.x -= car.wheels[0].omega * sp.wr / 0.2 * dt;
            if (D.coast > 2) { S.phase = 'bay'; this.render(); }
        }
    }

    // ------------------------------------------------------------------ the tuner
    startTune() {
        const g = this.game, S = this.state;
        if (S.phase !== 'bay' || (this.tuner && !this.tuner.done)) return;
        const n = this.teamN || 0, c = tuneCost(n);
        if (c > g.money) { g.ui.message(`Not enough money: the team costs ${cash(c)}`, 2.5); if (g.audio) g.audio.beep(3); return; }
        if (c) { g.money -= c; if (g.audio) g.audio.cash(); }
        this.hoursSpent = (this.hoursSpent || 0) + tuneHours(n);
        const ctx = { kind: S.car.kind, base: SPECS[S.car.kind], build: cleanBuild(this.draft), look: S.car.look || null };
        this.tuner = makeTuner(ctx, this.goal || 'balanced', { team: n });
        this.tuneTeam = n; this.tuneAcc = 0;
        g.ui.message(n ? `The team gets to work (${cash(c)})` : 'The laptop starts trying settings', 2.5);
        this.render();
    }
    tuneDone() {
        const T = this.tuner;
        this.draft = JSON.parse(JSON.stringify(T.best));
        this.designD = { ...this.draft.engine }; this.designRes = computeEngine(this.designD);
        this.buildStand();
        this.applyDraft();
        this.game.ui.message(`Tuned for ${TUNE_GOALS[T.goal].toLowerCase()}: ${T.before.hp} -> ${T.after.hp} hp, 0-100 ${T.before.z100} -> ${T.after.z100} s, top ${T.before.top} -> ${T.after.top} km/h`, 5);
        if (this.game.audio) this.game.audio.fanfare();
        this.render();
    }

    // ------------------------------------------------------------------ buying, leaving
    buy() {
        const g = this.game, S = this.state, car = S.car;
        const bill = this.bill();
        if (!bill.total) { g.ui.message('Nothing new to buy', 1.5); return; }
        if (bill.total > g.money) { g.ui.message(`Not enough money: that costs ${cash(bill.total)}`, 2.5); if (g.audio) g.audio.beep(3); return; }
        g.money -= bill.total;
        if (g.audio) g.audio.cash();
        this.adopt(car);
        const b = cleanBuild(this.draft);
        car.build = b; car.applyTune();
        g.carConfig.build = JSON.parse(JSON.stringify(b));
        // a nitrous shot needs a bottle
        if (b.nosShot > 0 && !(car.tune.nitrous > 0)) { car.tune.nitrous = 1; g.carConfig.tune = { ...(g.carConfig.tune || {}), nitrous: 1 }; car.nos = 6; }
        car.nosK = b.nosShot ? 1 + b.nosShot * 745.7 / car.spec.power : undefined;
        this.base = JSON.parse(JSON.stringify(b)); this.basePerf = this.perfOf(this.base);
        if (this.test) this.test = null;
        g.ui.message(`Bought: ${bill.items.length} change${bill.items.length > 1 ? 's' : ''} for ${cash(bill.total)}`, 3);
        g.autosaveSoon('garage');
        this.render();
    }
    adopt(car) {
        const g = this.game;
        if (g.ownCar === car) return;
        if (g.ownCar) g.ownCar.owned = false;
        g.ownCar = car; car.owned = true; car.npc = false;
        const u = car.material.userData;
        g.carConfig = { kind: car.kind, paint: u.uPaint.value.getHex(), finish: u.finish || 'metallic', rim: car.rim, rimColor: car.rimColor, tint: u.uTint.value, tune: { ...car.tune }, look: car.look || undefined };
    }

    // Esc: a screen of the body shop or the desk goes back here; here it is "drive out"
    back() {
        if (this.state && this.state.phase === 'bay' && this.game.ui.current === 'workshop') this.leave();
    }

    leave() {
        const g = this.game, S = this.state;
        if (!S || S.phase !== 'bay') return;
        if (this.tuner && !this.tuner.done) { this.tuner.finish(); this.tuneDone(); }
        // nothing bought: the car goes back to what it had
        const left = this.bill().total > 0;
        if (left && !this.testing) { this.draft = JSON.parse(JSON.stringify(this.base)); this.applyDraft(); g.ui.message('Nothing bought: the car is as it came in', 2.5); }
        g.ui.hideAll();
        this.openBay(false); S.bonnet = false;
        S.phase = 'out'; S.v = 0; S.z = BAYZ;
        this.hallDoor.doorGoal = 1;
        this.view = 'orbit'; this.camPos = null;
        g.ui.message('Hold S to reverse out of the door', 3);
    }

    // through the door: back on the street in front of the garage, facing it
    outside() {
        const g = this.game, S = this.state, car = S.car, s = S.site;
        this.fade(() => {
            if (this.bayMesh) { if (this.bayMesh.parent) this.bayMesh.parent.remove(this.bayMesh); this.bayMesh = null; }
            this.hall.visible = false;
            this.engineOn = false;
            const x = s.dx - s.ox * (car.spec.L / 2 + 1.2), z = s.dz - s.oz * (car.spec.L / 2 + 1.2);
            const yaw = Math.atan2(s.ox, s.oz);
            car.place(x, g.world.groundAt(x, z), z, yaw);
            car.body.receiveShadow = true;
            car.gear = 1;
            const back = this.saved || {};
            const hrs = (this.hoursSpent || 0);
            g.hour = ((back.hour ?? g.hour) + hrs + 0.4) % 24;
            this.world.weather.setting = back.weather || 'clear';
            this.hoursSpent = 0;
            s.door = 1; s.doorGoal = 1; s.panel.position.y = DOOR_H - 0.25; s.panel.scale.y = 0.1;
            this.state = null; this.tuner = null;
            g.state = 'playing';
            g.ui.hideAll(); g.ui.showHud(true);
            g.canvas.focus(); g.input.clearButtons();
            if (g.audio && g.audio.vehicle) g.audio.vehicle.last = null;
            if (hrs) g.ui.message(`${hrs} hours went by in the garage`, 3);
            if (this.testStart) { const T = this.testStart; this.testStart = null; this.test = T; T.car = car; g.ui.message('Test drive: two minutes. Drive back into the garage to buy the parts.', 4); }
            g.autosaveSoon('garage');
        });
    }

    // a test drive: out with the draft on the car, unpaid
    startTest() {
        const S = this.state;
        if (S.phase !== 'bay') return;
        this.testStart = { site: S.site, t: 120, draft: JSON.parse(JSON.stringify(this.draft)), base: JSON.parse(JSON.stringify(this.base)), shown: -1 };
        this.testing = true;
        this.leave();
        this.testing = false;
    }
    endTest(msg) {
        const g = this.game, T = this.test;
        this.test = null;
        g.ui.mission(null);
        if (T && T.car) { T.car.build = T.base && JSON.stringify(T.base) !== JSON.stringify(blankBuild()) ? cleanBuild(T.base) : (T.car === g.ownCar && g.carConfig && g.carConfig.build ? cleanBuild(g.carConfig.build) : null); T.car.applyTune(); }
        g.ui.message(msg, 4);
    }

    // ------------------------------------------------------------------ the body shop and the service desk, from inside
    openBody() {
        const g = this.game, S = this.state, B = g.bodyshop;
        if (!B) return;
        // (what is on the draft so far stays: the body shop's own Buy pays for its own parts)
        g.ui.hideAll();
        g.state = 'playing';      // (the body shop opens only from play)
        B.open({ x: this.hallPos.x, z: this.hallPos.z + BAYZ, y: this.hallPos.y, yaw: 0, name: S.site.name, inBay: true, workshop: this }, 'car');
        if (g.state !== 'bodyshop') { g.state = 'workshop'; g.ui.show('workshop'); }
    }
    openDesk() {
        const g = this.game, S = this.state;
        if (!g.garage) return;
        g.ui.hideAll();
        g.garage.open({ name: S.site.name, spot: { x: this.hallPos.x, z: this.hallPos.z + BAYZ, y: this.hallPos.y, yaw: 0 }, inBay: true, workshop: this });
    }
    // back from the body shop or the desk (their close())
    resume(car) {
        const g = this.game, S = this.state;
        if (!S) return;
        if (car && car !== S.car) {
            // the desk swapped the car: the new one stands on the bay
            S.car = car;
            softbodyRelease(g, car);
            this.placeCar(car, BAYZ, 0);
            for (const w of car.wheels) { w.grounded = true; w.comp = car.restComp; }
            car.body.receiveShadow = false;
            if (g.audio && g.audio.vehicle) g.audio.vehicle.last = null;
        }
        g.state = 'workshop';
        g.ui.hideAll(); g.ui.showHud(false);
        this.camPos = null;
        this.openScreen();
    }
}
