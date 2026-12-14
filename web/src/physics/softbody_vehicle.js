// Soft-body vehicles: a builder that turns a small parameter record into a node-and-beam
// structure (body cage, crumple zones, engine on mounts, doors, bonnet, boot and bumpers
// on breakable hinges, latches and mounts, double-wishbone suspension with springs,
// dampers, bump stops and anti-roll bars, a steering rack), and the vehicle that drives
// it: wheels with spin, a load-sensitive combined-slip tyre model with relaxation
// lengths, engine, automatic gearbox, differentials, brakes with ABS, aerodynamics.
//
// Like softbody.js this is ONE function, softbodyVehicleLib(core), so a Web Worker can
// be made from its source text.
//
// Axes as the game's car meshes: x to the vehicle's left, y up, z forwards; the origin
// is on the ground midway between the axles.

import { SOFT } from './softbody.js';

export function softbodyVehicleLib(core) {
    'use strict';

    const { BodyBuilder, T_BOUNDED, T_SUPPORT, T_ROPE, BETA } = core;
    const G = 9.81;
    // Round 18: the owner's budget, at most 100 nodes and 600 beams a vehicle (it was 126-192 nodes and
    // 1,047-1,371 beams). The cage is two nodes across (the body's sides), three up (floor and sills,
    // the belt line, the roof or top) and six stations along: the bumper faces, the wheel arches and
    // the pillars. Panels, bumpers and the engine are three nodes each, and the steering moves the
    // tie rods' length instead of rack nodes; the spring's top is the cage node over the arch.
    // Round 20: every vehicle has exactly BUDGET.nodes nodes and BUDGET.beams beams. A type with fewer
    // fittings (a van has two doors, a bus no bonnet) has more stations along its body instead, so the
    // nodes are spread evenly over its real length; what is still missing after that are bulkhead
    // nodes on the centre line (internal braces). The beams are made up to the count from a list of
    // braces in a fixed order: the diagonals through each cell of the cage (shear), then diagonals over
    // two stations on the sides, the floor and the roof, always a left and right pair together.
    const NX = 2, NY = 3;                    // cage lattice: across, up (the length is the type's stations)
    const FRAC = [0, 0.62, 1];               // heights of the three layers between floor and top
    const BUDGET = { nodes: 100, beams: 600 };
    const TYRE_C = 1.45, TYRE_B = Math.tan(Math.PI / (2 * TYRE_C));   // force curve, peak at normalised slip 1
    const SLIP_PEAK = 0.10, ALPHA_PEAK = 0.14;   // slip ratio and tan(slip angle) at the peak
    const RELAX_X = 0.12, RELAX_Y = 0.35;        // tyre relaxation lengths, metres
    const TOE_RATE = 1.0;                         // 1/s: how fast a rear tyre's heading follows its wheel's own toe (round 30)

    // ------------------------------------------------------------------ body types
    // stations: where the cage has a ring of nodes, as a share of the length from the rear.
    // zones: one letter per cell between stations: r rear crumple, f front crumple, c cabin
    // (the strong part), b body (cargo, load bed). doors: pairs of stations [rear, front].
    const TYPES = {
        sedan: {
            L: 4.85, W: 1.84, H: 1.45, axleT: [0.21, 0.79], track: 1.58, mass: 1550, front: 0.60, bottom: 0.30, wr: 0.33, tw: 0.23, roofK: 0.78,
            stations: [0, 0.21, 0.42, 0.62, 0.79, 1], zones: 'rccgf', doors: [[2, 3], [1, 2]], bonnet: [3, 5], boot: 'lid',
            top: [[0, 0.9], [0.1, 0.97], [0.22, 1.0], [0.31, 1.37], [0.4, 1.44], [0.57, 1.44], [0.7, 1.03], [0.92, 0.87], [1, 0.75]],
            engine: 'front', power: 152000, torque: 250, redline: 6600, idle: 800, gears: [3.3, 2.0, 1.42, 1.07, 0.84, 0.68], final: 3.9, drive: 'F',
            grip: 1.0, brake: 1.0, drag: 0.78, downforce: 0.3, rideHz: 1.35, bump: 0.09, droop: 0.11,
        },
        hatch: {
            L: 4.26, W: 1.79, H: 1.48, axleT: [0.17, 0.795], track: 1.55, mass: 1400, front: 0.62, bottom: 0.30, wr: 0.33, tw: 0.23, roofK: 0.8,
            stations: [0, 0.17, 0.43, 0.64, 0.795, 1], zones: 'rccgf', doors: [[2, 3], [1, 2]], bonnet: [3, 5], boot: 'gate',
            top: [[0, 1.05], [0.05, 1.37], [0.11, 1.46], [0.5, 1.47], [0.64, 1.03], [0.9, 0.88], [1, 0.75]],
            engine: 'front', power: 180000, torque: 370, redline: 6800, idle: 850, gears: [3.4, 2.1, 1.5, 1.15, 0.9, 0.72], final: 3.6, drive: 'F',
            grip: 1.04, brake: 1.05, drag: 0.55, downforce: 0.3, rideHz: 1.45, bump: 0.085, droop: 0.10,
        },
        suv: {
            L: 4.9, W: 1.97, H: 1.8, axleT: [0.2, 0.79], track: 1.67, mass: 2100, front: 0.54, bottom: 0.44, wr: 0.39, tw: 0.27, roofK: 0.84,
            stations: [0, 0.2, 0.46, 0.67, 0.79, 1], zones: 'rccgf', doors: [[2, 3], [1, 2]], bonnet: [3, 5], boot: 'gate',
            top: [[0, 1.28], [0.05, 1.72], [0.1, 1.8], [0.62, 1.8], [0.74, 1.3], [0.93, 1.2], [1, 1.02]],
            engine: 'front', power: 216000, torque: 353, redline: 6400, idle: 750, gears: [4.7, 3.1, 2.1, 1.67, 1.29, 1.0, 0.84, 0.67], final: 3.45, drive: 'A',
            grip: 0.88, brake: 0.95, drag: 1.1, downforce: 0.3, rideHz: 1.3, bump: 0.11, droop: 0.13,
        },
        pickup: {
            L: 5.9, W: 2.03, H: 1.95, axleT: [0.18, 0.8], track: 1.72, mass: 2250, front: 0.56, bottom: 0.48, wr: 0.42, tw: 0.28, roofK: 0.84,
            stations: [0, 0.18, 0.41, 0.57, 0.76, 1], zones: 'bbccf', doors: [[3, 4], [2, 3]], bonnet: [4, 5], boot: 'tailgate',
            top: [[0, 1.2], [0.385, 1.2], [0.425, 1.88], [0.48, 1.95], [0.66, 1.95], [0.73, 1.42], [0.94, 1.33], [1, 1.16]],
            engine: 'front', power: 298000, torque: 542, redline: 6000, idle: 700, gears: [4.7, 2.99, 2.15, 1.77, 1.52, 1.28, 1.0, 0.85, 0.69, 0.64], final: 3.55, drive: 'R',
            grip: 0.95, brake: 0.92, drag: 2.2, downforce: 0.3, rideHz: 1.5, bump: 0.11, droop: 0.13,
        },
        van: {
            L: 5.5, W: 2.05, H: 2.5, axleT: [0.2, 0.8], track: 1.74, mass: 2350, front: 0.52, bottom: 0.44, wr: 0.38, tw: 0.25, roofK: 0.93,
            stations: [0, 0.2, 0.33, 0.47, 0.64, 0.8, 1], zones: 'rbbbcf', doors: [[4, 5]], bonnet: [5, 6], boot: 'gate',
            top: [[0, 2.4], [0.02, 2.5], [0.74, 2.5], [0.8, 2.3], [0.885, 1.46], [0.97, 1.22], [1, 1.1]],
            engine: 'front', power: 138000, torque: 375, redline: 4800, idle: 750, gears: [4.6, 2.7, 1.7, 1.25, 1.0, 0.78], final: 3.7, drive: 'R',
            grip: 0.92, brake: 0.9, drag: 1.6, downforce: 0.2, rideHz: 1.5, bump: 0.10, droop: 0.12,
        },
        truck: {
            L: 7.6, W: 2.4, H: 3.1, axleT: [0.22, 0.86], track: 1.95, mass: 7500, front: 0.42, bottom: 0.70, wr: 0.50, tw: 0.32, roofK: 0.96,
            stations: [0, 0.22, 0.39, 0.56, 0.72, 0.86, 1], zones: 'bbbbcf', doors: [[4, 5]], bonnet: null, boot: 'gate',
            top: [[0, 3.0], [0.72, 3.1], [0.74, 2.75], [0.95, 2.7], [1, 2.2]],
            engine: 'front', power: 210000, torque: 1100, redline: 2800, idle: 600, gears: [6.8, 4.0, 2.6, 1.8, 1.3, 1.0, 0.78], final: 4.4, drive: 'R',
            grip: 0.85, brake: 0.8, drag: 3.6, downforce: 0, rideHz: 1.7, bump: 0.10, droop: 0.12, crush: 0.6,
        },
        bus: {
            L: 11.0, W: 2.5, H: 3.1, axleT: [0.26, 0.82], track: 2.05, mass: 11500, front: 0.38, bottom: 0.45, wr: 0.50, tw: 0.32, roofK: 0.96,
            stations: [0, 0.26, 0.4, 0.54, 0.68, 0.82, 1], zones: 'rbbbbf', doors: [[5, 6]], bonnet: null, boot: null,
            top: [[0, 2.9], [0.03, 3.1], [0.96, 3.1], [1, 2.8]],
            engine: 'rear', power: 220000, torque: 1200, redline: 2600, idle: 600, gears: [6.3, 3.5, 2.1, 1.45, 1.0, 0.75], final: 5.0, drive: 'R',
            grip: 0.82, brake: 0.75, drag: 4.2, downforce: 0, rideHz: 1.5, bump: 0.10, droop: 0.12, crush: 0.5,
        },
        sports: {
            L: 4.78, W: 1.9, H: 1.35, axleT: [0.2, 0.79], track: 1.6, mass: 1700, front: 0.53, bottom: 0.26, wr: 0.35, tw: 0.27, roofK: 0.76,
            stations: [0, 0.2, 0.44, 0.55, 0.65, 0.79, 1], zones: 'rcccgf', doors: [[2, 4]], bonnet: [4, 6], boot: 'lid',
            top: [[0, 0.9], [0.12, 1.0], [0.19, 1.05], [0.32, 1.3], [0.42, 1.35], [0.55, 1.34], [0.66, 1.0], [0.93, 0.86], [1, 0.72]],
            engine: 'front', power: 339000, torque: 617, redline: 6500, idle: 750, gears: [2.97, 2.07, 1.43, 1.0, 0.71, 0.57], final: 3.73, drive: 'R', lsd: 0.35,
            grip: 1.05, brake: 1.08, drag: 0.62, downforce: 0.45, rideHz: 1.9, bump: 0.065, droop: 0.075, zeta: 0.5,
        },
        bike: {
            L: 2.06, W: 0.5, H: 1.2, axleT: [0.16, 0.84], track: 0, mass: 300, front: 0.5, bottom: 0.30, wr: 0.31, tw: 0.16, roofK: 0.8,
            stations: [0, 0.16, 0.38, 0.62, 0.84, 1], zones: 'bbbbb', doors: [], bonnet: null, boot: null,
            top: [[0, 0.85], [0.3, 0.95], [0.6, 1.2], [0.85, 1.1], [1, 0.9]],
            engine: 'centre', power: 150000, torque: 120, redline: 13500, idle: 1300, gears: [2.6, 2.0, 1.67, 1.44, 1.29, 1.19], final: 4.4, drive: 'R',
            grip: 1.12, brake: 1.1, drag: 0.36, downforce: 0, rideHz: 2.2, bump: 0.07, droop: 0.08, single: true, crush: 1.6, vmax: 37,
        },
    };

    // The game's own car kinds (web/src/vehicles/carmodels.js SPECS) as soft-body types.
    const KIND_TYPE = { saloon: 'sedan', police: 'sedan', taxi: 'sedan', hatch: 'hatch', suv: 'suv', pickup: 'pickup', van: 'van', muscle: 'sports', super: 'sports' };

    // A full parameter record: a body type's defaults with anything in `over` on top.
    function vehicleParams(type, over) {
        const base = TYPES[type];
        if (!base) throw new Error('unknown body type ' + type);
        const p = Object.assign({ type }, base, over || {});
        if (over && over.wheelbase && !over.axleT) {
            const mid = (base.axleT[0] + base.axleT[1]) / 2, half = over.wheelbase / p.L / 2;
            p.axleT = [mid - half, mid + half];
        }
        p.wheelbase = (p.axleT[1] - p.axleT[0]) * p.L;
        return p;
    }

    // From one of the game's SPECS entries (length, width, height, profile, engine, gears...).
    function paramsFromSpec(kind, S, over) {
        const type = KIND_TYPE[kind] || (S && S.softType) || 'sedan';   // (the catalogue's vehicles name their own type)
        const o = {
            L: S.L, W: S.W, H: S.H, axleT: S.axles.slice(), track: S.track, mass: S.mass, bottom: Math.max(0.2, S.bottom - 0.02), wr: S.wr, tw: S.tw, roofK: S.roofK,
            top: S.top.map((q) => [q[0], q[1]]), power: S.power, torque: S.torque, redline: S.redline, idle: S.idle, gears: S.gears.slice(), final: S.final, drive: S.drive,
            grip: S.grip, brake: S.brake, drag: S.drag, downforce: S.downforce ?? 0.3,
        };
        // (round 28) the real car's layout and aids (vehicles/realperf.js): the share of weight on the front
        // wheels, where the engine sits, the limited-slip differential (its bias ratio as the share of torque
        // it can move across), the top speed limit, traction control
        // (the share on the front is held at 0.48 or more here. Round 28 did so because rear-heavy cars weaved and spun
        // from about 250 km/h; round 30 found and cured the weave (the rear wheels' self-steer, see forces()), but at
        // the real split a Corvette or F40 still swings its tail when it lifts off or brakes hard near 300 km/h, more
        // than its real stability control would allow (ours is capped at a fifth of the grip): REPORT-sbs-r30-physics.md)
        if (S.front) o.front = Math.max(0.48, S.front);
        if (S.layout === 'MR' || S.layout === 'MA') o.engine = 'mid'; else if (S.layout === 'RR') o.engine = 'rear';
        if (S.lsd > 1) o.lsd = +((S.lsd - 1) / (S.lsd + 1)).toFixed(3);
        if (S.vmax) o.vmax = S.vmax;
        if (S.tc === false) o.tc = false;
        // Round 30: brakes as the rigid model has them (vehicles/car.js): the share on the front wheels follows the
        // real weight split plus what comes forward as the car slows, and a car without ABS (before 1993, trucks
        // before 1998) locks its wheels when the pedal asks more than the tyres hold. Every soft-body car had ABS
        // and 65 % at the front before, so a 1980s car stopped up to 15 % shorter than its road test.
        if (S.abs === false) o.abs = false;
        if (S.front) o.brakeFront = Math.max(0.55, Math.min(0.78, S.front + 0.12));
        if (S.curve) o.curve = S.curve;
        if (S.tqTab) o.tqTab = S.tqTab.slice();      // (round 30: the garage's engine)
        if (kind === 'super') Object.assign(o, { engine: 'mid', front: 0.43, lsd: 0.4, rideHz: 2.1, bonnet: null });
        return vehicleParams(type, Object.assign(o, over || {}));
    }

    function profileY(top, t) {
        if (t <= top[0][0]) return top[0][1];
        for (let i = 0; i < top.length - 1; i++) {
            const a = top[i], b = top[i + 1];
            if (t >= a[0] && t <= b[0]) return a[1] + (b[1] - a[1]) * (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
        }
        return top[top.length - 1][1];
    }

    // f: stiffness as a share of what the stability rule allows; y: the force at which a
    // beam starts to bend for good, as a share of the vehicle's weight. Both are for body
    // softness 1; a softer body divides them.
    const ZONE = {
        // (round 18, the 100-node lattice: fewer, longer beams carry each load, so the cabin is made
        // stronger and the crumple zones a little softer to keep the crash as it was)
        c: { f: 0.9, y: 2.3, group: 'cabin', rank: 3, w: 1.2 },
        b: { f: 0.6, y: 0.85, group: 'body', rank: 2, w: 1.0 },
        f: { f: 0.3, y: 0.15, group: 'front', rank: 1, w: 0.8 },
        // (round 18) g: the front between the A-pillar and the front wheel arch, which carries the front
        // suspension: it crumples in a hard crash, but later than the nose
        g: { f: 0.4, y: 0.36, group: 'front', rank: 1, w: 0.9 },
        r: { f: 0.3, y: 0.17, group: 'rear', rank: 1, w: 0.8 },
    };

    // ------------------------------------------------------------------ builder
    // Returns { body, meta }: the solver body in its design position and everything the
    // vehicle needs to know about it (which node is what).
    function buildVehicle(p, h) {
        const b = new BodyBuilder();
        const NZ = p.stations.length;
        const tMid = (p.axleT[0] + p.axleT[1]) / 2;
        const zOf = (t) => (t - tMid) * p.L;
        const zRear = zOf(p.axleT[0]), zFront = zOf(p.axleT[1]);
        // Body softness, the one tuning factor: 1 is the default (on the soft side: dents at city
        // speeds), 0.5 a stiff body, 2 a very soft one. It divides the stiffness of the body,
        // and with it the force at which metal bends and hinges, latches and mounts let go.
        const soft = Math.max(0.25, Math.min(4, p.softness !== undefined ? p.softness : 1));
        const ms = p.mass / 1500 / soft;                // forces that break things scale with the vehicle
        const yieldUnit = p.mass * G * (p.crush || 1) / soft;
        const mk = p.mass / 1500;                       // and masses of fittings with its mass
        const single = !!p.single;
        const stZ = [], stTop = [], stBot = [];
        for (let k = 0; k < NZ; k++) {
            const t = p.stations[k];
            stZ.push(zOf(t));
            stTop.push(Math.max(p.bottom + 0.45, profileY(p.top, Math.min(0.97, Math.max(0.03, t)))));
            stBot.push(p.bottom + (k === 0 || k === NZ - 1 ? 0.05 : 0));
        }
        const zoneOfCell = (k) => ZONE[p.zones[k]];
        const yOf = (j, k) => stBot[k] + (stTop[k] - stBot[k]) * FRAC[j];
        const beltY = p.bottom + (p.H - p.bottom) * FRAC[2];
        const halfW = (j, k) => {
            let w = p.W / 2;
            if (j === NY - 1 && stTop[k] > beltY + 0.2) w *= p.roofK;      // the greenhouse leans in
            if (k === 0 || k === NZ - 1) w *= 0.93;
            return w;
        };
        // ---- cage lattice
        const cg = (i, j, k) => i + NX * (j + NY * k);
        const layerW = [1.6, 0.9, 0.55];
        const cageW = [];
        for (let k = 0; k < NZ; k++) {
            const za = zoneOfCell(Math.max(0, k - 1)), zb = zoneOfCell(Math.min(NZ - 2, k));
            for (let j = 0; j < NY; j++) {
                for (let i = 0; i < NX; i++) {
                    b.node((i / (NX - 1) - 0.5) * 2 * halfW(j, k), yOf(j, k), stZ[k], 1);
                    cageW.push(layerW[j] * Math.max(za.w, zb.w));      // (round 18: no centre column, both sides alike)
                }
            }
        }
        const nCage = NX * NY * NZ;
        // (round 20: with the braces beside them the cabin's own beams bend at a little less load, so that a hard crash still reaches it)
        const BRACED = 0.85;
        const cageBeam = (a, c, ka, kb, extra) => {
            let z;
            if (ka === kb) {
                const za = ka > 0 ? zoneOfCell(ka - 1) : zoneOfCell(0), zb = ka < NZ - 1 ? zoneOfCell(ka) : zoneOfCell(NZ - 2);
                z = za.rank > zb.rank || (za.rank === zb.rank && za.y > zb.y) ? za : zb;
            } else {
                z = zoneOfCell(Math.min(ka, kb));
                if (Math.abs(ka - kb) > 1) { const z2 = zoneOfCell(Math.min(ka, kb) + 1); if (z2.rank < z.rank || (z2.rank === z.rank && z2.y < z.y)) z = z2; }
            }
            // pillars, roof rails and the roof itself are lighter stuff than the floor and sills: a roll
            // over leaves its mark on them
            const ja = Math.floor(a / NX) % NY, jc = Math.floor(c / NX) % NY;
            const roof = z.rank === 3 && (ja === NY - 1 || jc === NY - 1);
            // (round 20: a brace over two stations is long, thin stuff: it buckles at a share of the load of the rails)
            const xk = extra && extra.cross ? extra.cross : 1;
            // (round 20: a brace takes a set share of its lighter node's stiffness allowance, not an equal share with the
            // cage's own beams: the cage keeps the stiffness it was tuned with; it bends for good at 2 % of strain: at 1 % the braces took a set from ordinary driving in the game, a few joules, and the car pulled 0.35 m to one side over 200 m)
            if (extra && extra.share) return b.beam(a, c, { k: 0, share: extra.share * z.f / soft, yieldStrain: 0.02, breakStrain: 0.6, group: z.group, dup: !!extra.dup });
            return b.beam(a, c, { f: Math.min(1, (roof ? 0.6 : z.f) / soft), yieldForce: (roof ? 0.4 : z.y * (z.rank === 3 ? BRACED : 1)) * yieldUnit * xk, breakStrain: 0.6, group: z.group, dup: !!(extra && extra.dup) });
        };
        for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
            const a = cg(i, j, k);
            // (round 18: with the sides only, the beams across are the cross-members and the engine hangs
            // between them: they bend at two and a half times the load of the rest)
            if (i + 1 < NX) cageBeam(a, cg(i + 1, j, k), k, k, { cross: 2.5 });
            if (j + 1 < NY) cageBeam(a, cg(i, j + 1, k), k, k);
            if (k + 1 < NZ) cageBeam(a, cg(i, j, k + 1), k, k + 1);
            if (i + 1 < NX && j + 1 < NY) { cageBeam(a, cg(i + 1, j + 1, k), k, k); cageBeam(cg(i + 1, j, k), cg(i, j + 1, k), k, k); }
            if (i + 1 < NX && k + 1 < NZ) { cageBeam(a, cg(i + 1, j, k + 1), k, k + 1); cageBeam(cg(i + 1, j, k), cg(i, j, k + 1), k, k + 1); }
            if (j + 1 < NY && k + 1 < NZ) { cageBeam(a, cg(i, j + 1, k + 1), k, k + 1); cageBeam(cg(i, j + 1, k), cg(i, j, k + 1), k, k + 1); }
            // (round 20: the four diagonals through the cell are the first of the braces, see below)
            // rails, sills and roof rails run on past one station (bending stiffness)
            if (k + 2 < NZ) cageBeam(a, cg(i, j, k + 2), k, k + 2);
            if (single) {
                if (i + 2 < NX) cageBeam(a, cg(i + 2, j, k), k, k);
                if (j + 2 < NY) cageBeam(a, cg(i, j + 2, k), k, k);
            }
        }
        // ---- surface of the cage: triangles (for other vehicles' nodes) and edges (for posts)
        const quad = (a, c, d, e) => { b.tri(a, c, d); b.tri(a, d, e); b.edge(a, c); b.edge(c, d); b.edge(d, e); b.edge(e, a); b.edge(a, d); };
        for (let k = 0; k < NZ - 1; k++) {
            for (let j = 0; j < NY - 1; j++) for (const i of [0, NX - 1]) quad(cg(i, j, k), cg(i, j + 1, k), cg(i, j + 1, k + 1), cg(i, j, k + 1));
            for (let i = 0; i < NX - 1; i++) for (const j of [0, NY - 1]) quad(cg(i, j, k), cg(i + 1, j, k), cg(i + 1, j, k + 1), cg(i, j, k + 1));
        }
        for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) for (const k of [0, NZ - 1]) quad(cg(i, j, k), cg(i + 1, j, k), cg(i + 1, j + 1, k), cg(i, j + 1, k));

        const nearestCage = (x, y, z, count, skip) => {
            const d = [];
            for (let n = 0; n < nCage; n++) {
                if (skip && skip(n)) continue;
                const q = b.nodes[n];
                d.push([(q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) + (q.z - z) * (q.z - z), n]);
            }
            d.sort((u, v) => u[0] - v[0] || u[1] - v[1]);
            return d.slice(0, count).map((e) => e[1]);
        };
        const attach = (n, count, o) => {
            const q = b.nodes[n];
            for (const c of nearestCage(q.x, q.y, q.z, count)) b.beam(n, c, o);
        };
        const fixedMass = [];           // nodes whose mass is given, not shared out
        const fnode = (x, y, z, m, o) => { const n = b.node(x, y, z, m, o); fixedMass.push(n); return n; };

        // ---- engine and gearbox: a stiff heavy prism on mounts
        const engMass = p.engineMass || (0.14 * p.mass + 30);
        const es = Math.cbrt(engMass / 250) * (single ? 0.7 : 1);
        let ezc = p.engine === 'front' ? zFront + (p.drive === 'F' ? 0.08 : -0.12) : p.engine === 'mid' ? zRear + 0.55 : p.engine === 'rear' ? zRear - 0.5 : 0;
        const eHalf = 0.3 * es;
        ezc = Math.max(stZ[0] + eHalf + 0.15, Math.min(stZ[NZ - 1] - eHalf - 0.15, ezc));
        const eW = Math.min(0.27 * es, p.W / 2 - 0.1), eY0 = p.bottom + 0.06, eY1 = eY0 + 0.5 * es;
        // (round 18: four nodes, a rigid tetrahedron, instead of the six-node prism: the two front
        // corners of the block low down, its rear low down on the centre line, and its top)
        // (a motorbike's: its first two nodes front and rear on the centre line, where the drive's reaction acts)
        const eng = single ? [fnode(0, eY0, ezc + eHalf, engMass / 4), fnode(0, eY0, ezc - eHalf, engMass / 4), fnode(-eW, eY1, ezc, engMass / 4), fnode(eW, eY1, ezc, engMass / 4)]
            : [fnode(-eW, eY0, ezc + eHalf, engMass / 4), fnode(eW, eY0, ezc + eHalf, engMass / 4), fnode(0, eY0, ezc - eHalf, engMass / 4), fnode(0, eY1, ezc, engMass / 4)];
        for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) b.beam(eng[i], eng[j], { f: 1, group: 'engine' });
        // (round 18: the block sits on the centre line and the cage has only its two sides, so each of
        // its nodes is mounted to a left and right pair of cage nodes: an odd count would pull it to one side)
        const mountCount = single ? 3 : 4;
        for (const e of eng) attach(e, mountCount, { f: single ? 0.7 : 1, yieldForce: 20000 * ms, breakForce: 45000 * ms, group: 'mounts' });
        // the mounts are rubber and oil: a damper beside each, or the block would bounce for seconds
        for (const e of eng) attach(e, mountCount, { k: 0, c: 4.7 * engMass, breakStretch: 0.12, group: 'mounts', dup: true });
        // pushed far enough, the block stacks up against the structure behind and ahead of it
        for (const e of eng) {
            const q = b.nodes[e];
            for (const c of nearestCage(q.x, q.y, q.z, mountCount + 2).slice(mountCount)) {
                const o = b.nodes[c];
                // (round 18: the coarse cage's nearest nodes are further away, as far as the nose: the stop
                // comes after 60 % of the gap, not 30 %, or the front could crush no more than 20 cm)
                b.beam(e, c, { f: 0.6, type: T_SUPPORT, rest: (single ? 0.7 : 0.4) * Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z), group: 'engine' });
            }
        }

        // ---- suspension
        const wheels = [];
        const springs = [];
        const rack = [];                 // beams whose rest length follows the steering
        const axleZ = [zFront, zRear];
        const frontLoad = p.mass * G * p.front, rearLoad = p.mass * G * (1 - p.front);
        const unsprung = Math.max(10, Math.min(330, 0.027 * p.mass)) * (single ? 1.6 : 1);
        const s = p.wr / 0.33;
        const zeta = p.zeta || 0.42;
        const susOpt = { f: 1, yieldStrain: 0.02, breakStrain: 0.3, group: 'suspension' };
        // arms and tie rods bend under about twice the hardest driving load: a kerb or a crash
        // leaves the wheel out of line and the car pulling to one side
        const armOpt = { f: 1, yieldForce: 22000 * ms, breakStrain: 0.3, group: 'suspension' };
        const hardOpt = { f: 1, group: 'suspension' };
        for (let ax = 0; ax < 2; ax++) {
            const zA = axleZ[ax];
            const load = (ax === 0 ? frontLoad : rearLoad) / (single ? 1 : 2);       // newtons on one wheel at rest
            const kt = load / 0.022;                                                    // tyre: 22 mm of squash at rest
            const yc = p.wr - 0.022;
            const sprung = load / G - unsprung;
            const wheelRate = sprung * Math.pow(2 * Math.PI * p.rideHz * (ax === 0 ? 1 : 1.08), 2);
            const axleSprings = [];
            const rackSide = [];
            const sides = single ? [0] : [1, -1];
            for (const sx of sides) {
                const xc = sx * p.track / 2;
                const m = unsprung;
                let A, B, Lo, U, S, LP1, LP2, UP1, UP2, T;
                const dir = ax === 0 ? -1 : 1;      // towards the middle of the vehicle
                if (!single) {
                    // the steering axis (lower to upper joint) runs close to the wheel's centre plane, so
                    // drive and brake forces have little leverage to steer the wheel
                    B = fnode(xc, yc, zA, m * 0.25);
                    A = fnode(xc - sx * 0.18 * s, yc, zA, m * 0.15);
                    Lo = fnode(xc - sx * 0.03 * s, yc - 0.13 * s, zA, m * 0.25);
                    U = fnode(xc - sx * 0.05 * s, yc + 0.15 * s, zA, m * 0.15);
                    // the steering arm: ahead of the axle at the front, behind it at the rear, so that
                    // side force toes the outer wheel the stable way; level with the lower arm and
                    // its link as long as the arm, so the wheel does not steer as it rises
                    S = fnode(xc - sx * 0.03 * s, yc - 0.13 * s, zA + (ax === 0 ? 0.20 : -0.20) * s, m * 0.20);
                    const xin = xc - sx * 0.46 * s;
                    LP1 = fnode(xin, yc - 0.10 * s, zA + 0.22 * s, 5 * mk + 2);
                    LP2 = fnode(xin, yc - 0.10 * s, zA - 0.22 * s, 5 * mk + 2);
                    UP1 = fnode(xc - sx * 0.40 * s, yc + 0.17 * s, zA + 0.15 * s, 4 * mk + 2);
                    UP2 = fnode(xc - sx * 0.40 * s, yc + 0.17 * s, zA - 0.15 * s, 4 * mk + 2);
                    // (round 18) the spring's top: the cage's belt-line node over the wheel arch
                    T = nearestCage(xc, yc + 0.5 * s, zA, 1, (n) => Math.floor(n / NX) % NY !== 1 || (b.nodes[n].x > 0) !== (sx > 0))[0];
                } else {
                    // one wheel on the centre line between two pairs of trailing links
                    B = fnode(0.09, yc, zA, m * 0.225);
                    A = fnode(-0.09, yc, zA, m * 0.225);
                    Lo = fnode(0, yc - 0.13 * s, zA, m * 0.20);
                    U = fnode(0, yc + 0.15 * s, zA, m * 0.15);
                    S = fnode(0, yc - 0.02 * s, zA + (ax === 0 ? 0.16 : -0.16) * s, m * 0.20);
                    LP1 = fnode(0.2, yc - 0.13 * s, zA + dir * 0.45, 4);
                    LP2 = fnode(-0.2, yc - 0.13 * s, zA + dir * 0.45, 4);
                    UP1 = fnode(0.2, yc + 0.15 * s, zA + dir * 0.45, 4);
                    UP2 = fnode(-0.2, yc + 0.15 * s, zA + dir * 0.45, 4);
                    T = fnode(0, yc + 0.50 * s, zA + dir * 0.12, 4);
                }
                const kn = [A, B, Lo, U, S];
                for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) b.beam(kn[i], kn[j], hardOpt);
                b.beam(Lo, LP1, armOpt); b.beam(Lo, LP2, armOpt); b.beam(U, UP1, armOpt); b.beam(U, UP2, armOpt);
                const tw = single ? [LP1, LP2, UP1, UP2, T] : [LP1, LP2, UP1, UP2];
                for (let i = 0; i < tw.length; i++) for (let j = i + 1; j < tw.length; j++) b.beam(tw[i], tw[j], susOpt);
                for (const n of tw) attach(n, 4, susOpt);
                // steering: the front wheels' tie rods end on rack nodes that slide; the rear ones on fixed nodes
                const q = b.nodes[S];
                // (the tie rods bent for good under the forces of ordinary steering at speed (yield at 14,000 per tonne):
                // after one quick steer the front wheels kept a toe, the car went on turning with the wheel let go and
                // leaned into that turn, "as I am driving straight, it leans" (test/cars_ground.mjs straight). They
                // do not bend for good now (four times the old limit still left a toe after a tap at 50 km/h); they still
                // break in a crash, and the suspension arms they hang on still bend.)
                const steerOpt = { f: 1, breakStrain: 0.3, group: 'steering' };
                const rackNodes = [];
                if (!single) {
                    // (round 18) the front tie rod runs from the steering arm to the front lower pivot and the
                    // rack is its length: steering changes the rest length as if the inner end moved across
                    if (ax === 0) rack.push({ beam: b.beam(S, LP1, steerOpt), node: S, anchor: LP1 });
                    else b.beam(S, LP2, steerOpt);
                    void q; void rackSide;
                } else {
                    for (const side of [1, -1]) {
                        const R = fnode(side * 0.2, q.y, q.z + dir * 0.45, 5);
                        b.beam(S, R, steerOpt);
                        if (ax === 0) {
                            rackNodes.push(R);
                            for (const anchor of [LP1, LP2, UP1, UP2]) rack.push({ beam: b.beam(R, anchor, { f: 1, group: 'steering' }), node: R, anchor });
                        } else for (const anchor of [LP1, LP2, UP1, UP2]) b.beam(R, anchor, susOpt);
                    }
                }
                // spring, damper and bump stops in one bounded beam from the lower joint to the tower
                const pl = b.nodes[Lo], pt = b.nodes[T];
                const Ld = Math.hypot(pt.x - pl.x, pt.y - pl.y, pt.z - pl.z);
                const mr = (pt.y - pl.y) / Ld;                                  // motion ratio
                const ks = wheelRate / (mr * mr);
                const cs = 2 * zeta * Math.sqrt(wheelRate * sprung) / (mr * mr);
                const spring = b.beam(Lo, T, {
                    k: ks, c: cs, type: T_BOUNDED, rest: Ld + sprung * G / mr / ks, rest0: Ld,
                    lmin: Ld - p.bump * mr, lmax: Ld + p.droop * mr, limK: 5 * ks, group: 'springs',
                });
                springs.push(spring); axleSprings.push(spring);
                const iw = 0.6 * unsprung * p.wr * p.wr * (single ? 0.5 : 1);
                b.nodes[B].extraK = b.nodes[A].extraK = 2.2 * kt + 2 * 1.1 * p.grip * load * TYRE_C * TYRE_B / (RELAX_X * SLIP_PEAK);
                wheels.push({
                    A, B, Lo, U, S, T, LP1, LP2, spring, front: ax === 0, left: sx >= 0, sx: sx === 0 ? 1 : sx, cw: single ? 0.5 : 1,
                    load, kt, ct: 2 * 0.1 * Math.sqrt(kt * unsprung), inertia: iw, radius: p.wr, x: xc, z: zA, y: yc, rackNodes,
                });
            }
            if (rackSide.length === 2) {
                // the rack: a bar between the two tie-rod ends, held by the subframes of both sides
                // (the far side's pivots are what locate it across the car)
                b.beam(rackSide[0].R, rackSide[1].R, { f: 1, group: 'steering' });
                for (let i = 0; i < 2; i++) {
                    const me = rackSide[i], other = rackSide[1 - i];
                    for (const anchor of me.anchors.concat(other.far)) rack.push({ beam: b.beam(me.R, anchor, { f: 1, group: 'steering' }), node: me.R, anchor });
                }
            }
            if (axleSprings.length === 2) b.coupler(axleSprings[0], axleSprings[1], b.beams[axleSprings[0]].k * (ax === 0 ? 0.4 : 0.25) / soft);
        }

        // ---- panels on hinges and latches
        const parts = [];
        // fold: the force at which the panel's own beams bend (a bonnet folds easily, a door is a side-impact beam)
        // (round 18: three nodes a panel, a triangle: two at the hinge edge and one at the latch)
        const panel = (name, pts, mass, fold) => {
            const ids = pts.map((q) => fnode(q[0], q[1], q[2], mass / 3));
            for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) b.beam(ids[i], ids[j], { f: Math.min(1, 0.7 / soft), yieldForce: fold * ms, breakStrain: 0.5, group: name });
            return ids;
        };
        const JT = NY - 1, JB = 1;     // the top layer and the belt line
        const hingeOpt = (name, f) => ({ f: 1, breakForce: f * ms, group: name + '.hinge' });
        // A latch lets go under load, before the panel it holds crumples: the cabin squeezing a
        // door, the front structure pushing a bonnet back against its hinges.
        const latchOpt = (name, f) => ({ f: 1, breakForce: f * ms, breakForceC: f * ms, group: name + '.latch' });
        const lidLatch = (name) => latchOpt(name, 9000);
        const stop = (name, n, c) => {
            const q = b.nodes[n], o = b.nodes[c];
            b.beam(n, c, { f: 0.7, type: T_SUPPORT, rest: 0.92 * Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z), group: name });
        };
        const addPart = (name, nodes, hinge, latch) => parts.push({ name, nodes, hinge, latch });
        const dn = ['f', 'r'];
        (p.doors || []).forEach((d, di) => {
            const k0 = d[0], k1 = d[1];
            for (const sx of [1, -1]) {
                const name = 'door_' + dn[Math.min(1, di)] + (sx > 0 ? 'l' : 'r');
                const ic = sx > 0 ? NX - 1 : 0;
                const xo = sx * (p.W / 2 + 0.03), zf = stZ[k1] - 0.05, zr = stZ[k0] + 0.05;
                const ylo = (yOf(0, k0) + yOf(0, k1)) / 2 + 0.06, yhi = (yOf(JB, k0) + yOf(JB, k1)) / 2;
                // front-low and front-high (the hinges), and the latch at the rear edge half way up
                const ids = panel(name, [[xo, ylo, zf], [xo, yhi, zf], [xo, (ylo + yhi) / 2, zr]], 22 * Math.sqrt(mk), 20000);
                const ho = hingeOpt(name, 30000), lo = latchOpt(name, 15000);      // (round 18: three latch beams, not eight: each takes more)
                const kf = Math.min(NZ - 1, k1 + 1), kr = Math.max(0, k0 - 1), io = NX - 1 - ic;
                for (const c of [cg(ic, 0, k1), cg(ic, JB, k1), cg(ic, 0, kf), cg(io, 0, k1)]) b.beam(ids[0], c, ho);
                for (const c of [cg(ic, JB, k1), cg(ic, 0, k1), cg(ic, JB, kf), cg(io, JB, k1)]) b.beam(ids[1], c, ho);
                for (const c of [cg(ic, 0, k0), cg(ic, JB, k0), cg(ic, 0, kr)]) b.beam(ids[2], c, lo);
                stop(name, ids[2], cg(io, JB, k0)); stop(name, ids[1], cg(io, JB, k1));
                // a check strap: the open door swings to about 65 degrees and no further
                b.beam(ids[2], cg(ic, 0, k0), { f: 0.3, type: T_ROPE, rest: 1.1 * (zf - zr), breakForce: 9000 * ms, group: name + '.hinge', dup: true });
                addPart(name, ids, name + '.hinge', name + '.latch');
            }
        });
        const lid = (name, kh, kl, mass, hingeF) => {
            // a lid over the cage top between the hinge station kh and the latch station kl
            const xo = Math.min(halfW(NY - 1, kh), halfW(NY - 1, kl)) - 0.1;
            const dz = stZ[kl] > stZ[kh] ? 1 : -1;
            const zh = stZ[kh] + dz * 0.07, zl = stZ[kl] - dz * 0.07;
            const yh = stTop[kh] + 0.03, yl = stTop[kl] + 0.03;
            const ids = panel(name, [[xo, yh, zh], [-xo, yh, zh], [0, yl, zl]], mass * Math.sqrt(mk), 12000);
            const ho = hingeOpt(name, hingeF), lo = lidLatch(name);
            const kn = Math.max(0, Math.min(NZ - 1, kh - dz));     // hinges hold on to the cabin side, not the crumple zone
            for (const [n, ic] of [[ids[0], NX - 1], [ids[1], 0]]) for (const c of [cg(ic, JT, kh), cg(NX - 1 - ic, JT, kh), cg(ic, JT, kn), cg(ic, JB, kh)]) b.beam(n, c, ho);
            for (const c of [cg(0, JT, kl), cg(NX - 1, JT, kl), cg(0, JB, kl), cg(NX - 1, JB, kl)]) b.beam(ids[2], c, lo);
            // the lid cannot swing down through the car: props against the structure at its hinge end
            stop(name, ids[2], cg(0, JB, kh)); stop(name, ids[2], cg(NX - 1, JB, kh));
            addPart(name, ids, name + '.hinge', name + '.latch');
        };
        const firstCabin = p.zones.search(/[cb]/), lastCabin = Math.max(p.zones.lastIndexOf('c'), p.zones.lastIndexOf('b')) + 1;
        if (p.bonnet) lid('bonnet', p.bonnet[0], p.bonnet[1], 17, 22000);
        if (p.boot === 'lid') lid('boot', Math.max(1, p.zones.indexOf('c')), 0, 14, 20000);
        if (p.boot === 'gate' || p.boot === 'tailgate') {
            // a door across the rear face: hinged at the top (a tailgate: at the bottom)
            const xo = halfW(1, 0) - 0.12, z = stZ[0] - 0.04;
            const tail = p.boot === 'tailgate';
            const yt = stTop[0] - 0.03, yb = stBot[0] + 0.3 * (stTop[0] - stBot[0]) + 0.02;
            const ids = panel('boot', [[xo, tail ? yb : yt, z], [-xo, tail ? yb : yt, z], [0, tail ? yt : yb, z]], 20 * Math.sqrt(mk), 6000);
            const ho = hingeOpt('boot', 22000), lo = lidLatch('boot');
            const jh = tail ? 0 : JT, jl = tail ? JT : 0;
            for (const [n, ic] of [[ids[0], NX - 1], [ids[1], 0]]) for (const c of [cg(ic, jh, 0), cg(NX - 1 - ic, jh, 0), cg(ic, jh, 1), cg(ic, JB, 0)]) b.beam(n, c, ho);
            for (const c of [cg(0, jl, 0), cg(NX - 1, jl, 0), cg(0, jl, 1), cg(NX - 1, jl, 1)]) b.beam(ids[2], c, lo);
            stop('boot', ids[2], cg(0, JB, 2)); stop('boot', ids[2], cg(NX - 1, JB, 2));
            addPart('boot', ids, 'boot.hinge', 'boot.latch');
        }
        if (!single) {
            for (const [name, k, dz] of [['bumper_f', NZ - 1, 1], ['bumper_r', 0, -1]]) {
                const xo = halfW(0, k) - 0.06, y = yOf(0, k) + 0.2, z = stZ[k] + dz * 0.07;
                const ids = [fnode(xo, y, z, 3.5 * mk), fnode(0, y, z + dz * 0.05, 3.5 * mk), fnode(-xo, y, z, 3.5 * mk)];
                for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) b.beam(ids[i], ids[j], { f: 1, yieldStrain: 0.05, breakStrain: 0.5, group: name });
                const mo = { f: 0.8, breakForce: 5000 * ms, breakStrainC: 0.5, group: name + '.mount' };
                const kn = k - dz;
                const moLong = Object.assign({}, mo, { breakForce: 2500 * ms });     // (the long ones back to the next station: they let go first)
                b.beam(ids[0], cg(NX - 1, 0, k), mo);
                for (const c of [cg(NX - 1, 1, k), cg(NX - 1, 0, kn)]) b.beam(ids[0], c, moLong);
                for (const c of [cg(0, 0, k), cg(NX - 1, 0, k)]) b.beam(ids[1], c, mo);
                for (const c of [cg(0, 0, kn), cg(NX - 1, 0, kn)]) b.beam(ids[1], c, moLong);
                b.beam(ids[2], cg(0, 0, k), mo);
                for (const c of [cg(0, 1, k), cg(0, 0, kn)]) b.beam(ids[2], c, moLong);
                parts.push({ name, nodes: ids, hinge: name + '.mount', latch: null });
            }
        }

        // ---- round 20: exactly BUDGET.nodes nodes. What is missing are bulkheads: a node on the centre line
        // in the middle of a station's ring, braced to the six nodes of the ring (an internal brace: a seat
        // cross-member, a cargo bulkhead), at stations spread evenly along the body, the ends last.
        const hubs = [];
        {
            const missing = BUDGET.nodes - b.nodes.length;
            if (missing < 0) throw new Error(p.type + ': ' + b.nodes.length + ' nodes, over the budget of ' + BUDGET.nodes);
            const order = [];
            for (let k = 1; k < NZ - 1; k++) order.push(k);
            // (the middle of the body first, then outwards by turns)
            order.sort((u, v) => Math.abs(u - (NZ - 1) / 2) - Math.abs(v - (NZ - 1) / 2) || u - v);
            order.push(0, NZ - 1);
            // (many of them, a motorbike: several up each station, the vehicle's own centre plane, each braced to the
            // two layers of the ring nearest to it and to the one under it)
            const laps = Math.ceil(missing / order.length), few = missing <= 12;
            // (not lighter than 2.5 kg, or a motorbike's balance is upset; and the cage keeps a quarter of the vehicle's mass)
            let fixedNow = 0; for (const n of fixedMass) fixedNow += b.nodes[n].m;
            const m = Math.min(Math.max(2.5, Math.min(0.012 * p.mass, 0.1 * p.mass / Math.max(1, missing))), Math.max(0.5, (0.74 * p.mass - fixedNow) / Math.max(1, missing)));
            const under = new Map();
            for (let q = 0; q < missing; q++) {
                const k = order[q % order.length], lap = Math.floor(q / order.length);
                const z = zoneOfCell(Math.min(NZ - 2, k));
                const fr = (lap + 1) / (laps + 1);
                const y = yOf(0, k) + (yOf(NY - 1, k) - yOf(0, k)) * fr;
                const n = fnode(0, y, stZ[k], m);
                const j0 = few ? 0 : Math.min(NY - 2, Math.floor(fr * (NY - 1)));
                // (its beams share out most of the node's own allowance: it is the lighter end of each)
                const o = { k: 0, share: 0.05 * z.f / ((few ? NY : 2) * NX + 2) / soft, damp: 4, yieldStrain: 0.02, breakStrain: 0.6, group: z.group };
                for (let j = j0; j < (few ? NY : j0 + 2); j++) for (let i = 0; i < NX; i++) b.beam(n, cg(i, j, k), o);
                if (under.has(k)) b.beam(n, under.get(k), o);
                under.set(k, n);
                hubs.push(n);
            }
        }
        // ---- round 20: exactly BUDGET.beams beams. The braces, in the order they are taken; each entry is a
        // left and right pair (or a set that is its own mirror image), so the body stays the same on both sides.
        {
            const braces = [], LONG_BRACE = { share: 0.002 };
            // 1. shear: the four diagonals through each cell of the cage (two mirrored pairs a cell)
            for (let k = 0; k + 1 < NZ; k++) for (let j = 0; j + 1 < NY; j++) {
                braces.push([[cg(0, j, k), cg(1, j + 1, k + 1), k, k + 1], [cg(1, j, k), cg(0, j + 1, k + 1), k, k + 1]]);
                braces.push([[cg(0, j + 1, k), cg(1, j, k + 1), k, k + 1], [cg(1, j + 1, k), cg(0, j, k + 1), k, k + 1]]);
            }
            const tier1 = braces.length;
            // 2. surface: diagonals over two stations on both sides (the sills to the belt line, the belt line to the roof)
            for (let k = 0; k + 2 < NZ; k++) for (let j = 0; j + 1 < NY; j++) {
                braces.push([[cg(0, j, k), cg(0, j + 1, k + 2), k, k + 2], [cg(1, j, k), cg(1, j + 1, k + 2), k, k + 2]]);
                braces.push([[cg(0, j + 1, k), cg(0, j, k + 2), k, k + 2], [cg(1, j + 1, k), cg(1, j, k + 2), k, k + 2]]);
            }
            // 3. the floor, the belt line and the roof: diagonals across the body over two stations
            for (let k = 0; k + 2 < NZ; k++) for (const j of [0, NY - 1, 1]) braces.push([[cg(0, j, k), cg(1, j, k + 2), k, k + 2], [cg(1, j, k), cg(0, j, k + 2), k, k + 2]]);
            // 4. internal: from the floor of one side to the roof of the other in each station's ring
            for (let k = 0; k < NZ; k++) braces.push([[cg(0, 0, k), cg(1, NY - 1, k), k, k], [cg(1, 0, k), cg(0, NY - 1, k), k, k]]);
            let missing = BUDGET.beams - b.beams.length;
            if (missing < 0) throw new Error(p.type + ': ' + b.beams.length + ' beams before the braces, over the budget of ' + BUDGET.beams);
            // an odd count: one more cross-member on the floor at the middle station (it is its own mirror image)
            if (missing % 2) { const k = NZ >> 1; cageBeam(cg(0, 0, k), cg(1, 0, k), k, k, { share: 0.002, dup: true }); missing--; }
            // taken evenly along the body: within a tier every `stride`-th pair, so that a tier that is only partly
            // needed is not all at the tail
            const take = (from, to) => {
                const n = to - from, want = Math.min(n, missing >> 1);
                for (let q = 0; q < want; q++) {
                    const e = braces[from + Math.min(n - 1, Math.floor((q + 0.5) * n / want))];
                    for (const [a, c, ka, kb] of e) if (cageBeam(a, c, ka, kb, from ? LONG_BRACE : null) >= 0) missing--;
                }
            };
            take(0, tier1);
            if (missing > 0) take(tier1, braces.length);
            if (missing !== 0) throw new Error(p.type + ': ' + (BUDGET.beams - missing) + ' beams, want ' + BUDGET.beams);
        }

        // ---- masses: what is left after the fixed parts is shared over the cage, sloped along
        // the length so the weight on the front axle comes out as asked
        let mFixed = 0, zFixed = 0;
        for (const n of fixedMass) { mFixed += b.nodes[n].m; zFixed += b.nodes[n].m * b.nodes[n].z; }
        const mCage = Math.max(p.mass * 0.25, p.mass - mFixed);
        const wb = zFront - zRear;
        const zTarget = (p.front - 0.5) * wb;                     // centre of mass, from the axle loads
        let S0 = 0, S1 = 0, Z0 = 0, Z1 = 0;
        for (let n = 0; n < nCage; n++) {
            const z = b.nodes[n].z, u = z / (p.L / 2), w = cageW[n];
            S0 += w; S1 += w * u; Z0 += w * z; Z1 += w * u * z;
        }
        const r = ((mFixed + mCage) * zTarget - zFixed) / mCage;
        let slope = (r * S0 - Z0) / (Z1 - r * S1);
        slope = Math.max(-0.8, Math.min(0.8, slope));
        const scale = mCage / (S0 + slope * S1);
        let mTot = mFixed, zTot = zFixed, yTot = 0;
        for (let n = 0; n < nCage; n++) {
            const q = b.nodes[n];
            q.m = scale * cageW[n] * (1 + slope * q.z / (p.L / 2));
            mTot += q.m; zTot += q.m * q.z;
        }
        for (const q of b.nodes) yTot += q.m * q.y;

        // (round 20) the braces' stiffness, now that the masses are known: a share of what the stability rule allows the lighter node
        for (const q of b.beams) if (q.share) { q.k = q.share * core.stiffnessLimit(Math.min(b.nodes[q.a].m, b.nodes[q.b].m), h); q.c = (q.damp || 2) * BETA * q.k; delete q.share; }
        const body = b.build(h);
        // ---- what the vehicle needs to find things again
        const firstC = p.zones.indexOf('c') >= 0 ? p.zones.indexOf('c') : Math.floor((NZ - 1) / 3);
        const lastC = p.zones.indexOf('c') >= 0 ? p.zones.lastIndexOf('c') + 1 : NZ - 1 - Math.floor((NZ - 1) / 3);
        const refNodes = [], pairX = [], pairZ = [];
        for (let k = firstC; k <= lastC; k++) for (let j = 0; j < NY; j++) {
            for (let i = 0; i < NX; i++) refNodes.push(cg(i, j, k));
            pairX.push(cg(NX - 1, j, k), cg(0, j, k));
        }
        for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) pairZ.push(cg(i, j, lastC), cg(i, j, firstC));
        let fy0 = 0, fz0 = 0;
        for (let i = 0; i < pairZ.length; i += 2) { fy0 += b.nodes[pairZ[i]].y - b.nodes[pairZ[i + 1]].y; fz0 += b.nodes[pairZ[i]].z - b.nodes[pairZ[i + 1]].z; }
        const gid = (name) => body.groups.indexOf(name);
        const meta = {
            params: p, dims: [NX, NY, NZ], nCage, fwdCos: fz0 / Math.hypot(fy0, fz0), fwdSin: fy0 / Math.hypot(fy0, fz0), stZ, stTop, stBot, firstC, lastC, firstCabin, lastCabin,
            halfW: (j, k) => halfW(j, k),
            refNodes: Int32Array.from(refNodes), pairX: Int32Array.from(pairX), pairZ: Int32Array.from(pairZ),
            wheels, springs,
            rack: rack.map((q) => {
                const a = b.nodes[q.node], c = b.nodes[q.anchor];
                return { beam: q.beam, dx: a.x - c.x, dy: a.y - c.y, dz: a.z - c.z };
            }),
            eng: Int32Array.from(eng), hubs: Int32Array.from(hubs),
            parts: parts.map((q) => ({ name: q.name, nodes: Int32Array.from(q.nodes), hinge: gid(q.hinge), latch: q.latch ? gid(q.latch) : -1 })),
            mass: mTot, frontShare: 0.5 + (zTot / mTot) / wb, cgH: yTot / mTot, wheelbase: wb, unsprung, engMass,
            single,
        };
        return { body, meta };
    }

    // ------------------------------------------------------------------ skinning helper
    // Bind points given in the vehicle's frame (a car mesh's vertices) to the cage: eight
    // nodes and weights per point. skinPoints() then moves each point by the weighted
    // displacement of its eight nodes.
    function bindPoints(meta, pts, count) {
        const n = count !== undefined ? count : pts.length / 3;
        const idx = new Uint16Array(n * 8), w = new Float32Array(n * 8);
        const NZ = meta.dims[2], stZ = meta.stZ;
        for (let v = 0; v < n; v++) {
            const x = pts[v * 3], y = pts[v * 3 + 1], z = pts[v * 3 + 2];
            let k = 0;
            while (k < NZ - 2 && z > stZ[k + 1]) k++;
            const fz = Math.max(0, Math.min(1, (z - stZ[k]) / (stZ[k + 1] - stZ[k])));
            const bot = meta.stBot[k] * (1 - fz) + meta.stBot[k + 1] * fz, top = meta.stTop[k] * (1 - fz) + meta.stTop[k + 1] * fz;
            const fv = Math.max(0, Math.min(1, (y - bot) / (top - bot)));
            let j = 0;
            while (j < NY - 2 && fv > FRAC[j + 1]) j++;
            const fy = (fv - FRAC[j]) / (FRAC[j + 1] - FRAC[j]);
            const hw0 = meta.halfW(j, k) * (1 - fz) + meta.halfW(j, k + 1) * fz, hw1 = meta.halfW(j + 1, k) * (1 - fz) + meta.halfW(j + 1, k + 1) * fz;
            const hw = hw0 * (1 - fy) + hw1 * fy;
            const fu = Math.max(0, Math.min(1, x / (2 * hw) + 0.5)) * (NX - 1);
            const i = Math.min(NX - 2, Math.floor(fu)), fx = fu - i;
            let o = v * 8;
            for (let c = 0; c < 8; c++, o++) {
                const di = c & 1, dj = (c >> 1) & 1, dk = (c >> 2) & 1;
                idx[o] = (i + di) + NX * ((j + dj) + NY * (k + dk));
                w[o] = (di ? fx : 1 - fx) * (dj ? fy : 1 - fy) * (dk ? fz : 1 - fz);
            }
        }
        return { idx, w, count: n };
    }

    // out[v] = rest[v] + sum of weight * (cage - cageRest) over the point's eight nodes.
    function skinPoints(bind, cage, cageRest, rest, out) {
        const idx = bind.idx, w = bind.w;
        for (let v = 0, o = 0; v < bind.count; v++) {
            let dx = 0, dy = 0, dz = 0;
            for (let c = 0; c < 8; c++, o++) {
                const n = idx[o] * 3, q = w[o];
                dx += q * (cage[n] - cageRest[n]); dy += q * (cage[n + 1] - cageRest[n + 1]); dz += q * (cage[n + 2] - cageRest[n + 2]);
            }
            out[v * 3] = rest[v * 3] + dx; out[v * 3 + 1] = rest[v * 3 + 1] + dy; out[v * 3 + 2] = rest[v * 3 + 2] + dz;
        }
        return out;
    }

    // ------------------------------------------------------------------ templates
    const templates = new Map();
    const flatEnv = { height: () => 0 };

    // A built and settled vehicle to copy from: building takes a few milliseconds and
    // letting it sink onto its springs a tenth of a second, so each kind is done once.
    function template(p, h, substeps) {
        const t = templates.get(JSON.stringify(p) + '|' + h);
        if (t) return t;
        const job = templateJob(p, h, substeps);
        while (!job.step(SETTLE_TICKS)) { /* all of it now */ }
        return job.template;
    }

    // The same in pieces, for whoever must not stop for that tenth of a second (the worker beside a running game:
    // while it settles a new kind of vehicle the bodies in play get no ticks). step(n) runs up to n ticks of the
    // settling and returns true when the template is ready (it is then the one template() returns for these
    // parameters). Null if the template exists already.
    const SETTLE_TICKS = 240;
    function templateJob(p, h, substeps) {
        const key = JSON.stringify(p) + '|' + h;
        if (templates.has(key)) return null;
        const built = buildVehicle(p, h);
        const t = { body: built.body, meta: built.meta, shape: null, originY: 0, cageRest: null };
        const w = new core.SoftWorld({ h, substeps, env: flatEnv });
        const v = new SoftVehicle(w, p, { template: t });
        v.place(0, 0, 0, 0);
        v.controls.handbrake = 1;
        let left = SETTLE_TICKS;
        return {
            template: t,
            step(n) {
                if (left <= 0) return true;
                for (; n > 0 && left > 0; n--, left--) w.tick();
                if (left > 0) return false;
                t.shape = new Float64Array(v.body.n * 3);
                v.localPositions(t.shape);
                t.originY = v.framePos[1];
                t.cageRest = new Float32Array(built.meta.nCage * 3);
                for (let i = 0; i < built.meta.nCage * 3; i++) t.cageRest[i] = t.shape[i];
                t.springLen = v.meta.springs.map((sb) => {
                    const a = v.body.bA[sb], c = v.body.bB[sb], q = v.body.pos;
                    return Math.hypot(q[c] - q[a], q[c + 1] - q[a + 1], q[c + 2] - q[a + 2]);
                });
                if (!templates.has(key)) templates.set(key, t);
                return true;
            },
        };
    }

    // ------------------------------------------------------------------ vehicle
    const WS = 14;   // numbers per wheel in wheelState
    const PS = 8;    // numbers per part in partState

    class SoftVehicle {
        // world: a SoftWorld. p: from vehicleParams() or paramsFromSpec(). o: { template } (internal)
        constructor(world, p, o) {
            const t = (o && o.template) || template(p, world.h, world.substeps);
            this.world = world;
            this.params = p;
            this.meta = t.meta;
            this.template = t;
            const body = this.body = t.body.clone();
            body.hook = this;
            world.add(body);
            const m = this.meta, nw = m.wheels.length;
            this.mass = m.mass;
            this.controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
            // wheels
            this.nw = nw;
            this.wA = new Int32Array(nw); this.wB = new Int32Array(nw); this.wU = new Int32Array(nw); this.wLo = new Int32Array(nw);
            this.wRa = new Int32Array(nw); this.wRb = new Int32Array(nw);
            this.wSx = new Float64Array(nw); this.wCw = new Float64Array(nw);
            this.wR = new Float64Array(nw); this.wKt = new Float64Array(nw); this.wCt = new Float64Array(nw); this.wI = new Float64Array(nw);
            this.wLoad0 = new Float64Array(nw); this.wMu = new Float64Array(nw); this.wAp = new Float64Array(nw);
            this.wOmega = new Float64Array(nw); this.wAngle = new Float64Array(nw);
            this.wZx = new Float64Array(nw); this.wZy = new Float64Array(nw);
            this.wDefl = new Float64Array(nw);
            this.wFz = new Float64Array(nw); this.wSlip = new Float64Array(nw); this.wSpin = new Float64Array(nw); this.wAlpha = new Float64Array(nw); this.wSkid = new Float64Array(nw);
            this.wT = new Float64Array(nw); this.wBrake = new Float64Array(nw); this.wAbs = new Float64Array(nw);
            this.wBurst = new Uint8Array(nw); this.wGround = new Uint8Array(nw); this.wLocked = new Uint8Array(nw);
            this.wFront = new Uint8Array(nw); this.wToe = new Float64Array(nw);
            for (let i = 0; i < nw; i++) {
                const w = m.wheels[i];
                this.wA[i] = w.A * 3; this.wB[i] = w.B * 3; this.wU[i] = w.U * 3; this.wLo[i] = w.Lo * 3;
                this.wRa[i] = (m.single ? m.eng[0] : w.LP1) * 3; this.wRb[i] = (m.single ? m.eng[1] : w.LP2) * 3;
                this.wSx[i] = w.sx; this.wCw[i] = w.cw; this.wR[i] = w.radius; this.wKt[i] = w.kt; this.wCt[i] = w.ct; this.wI[i] = w.inertia;
                this.wLoad0[i] = w.load; this.wMu[i] = 1.05 * p.grip; this.wAbs[i] = 1; this.wFront[i] = w.front ? 1 : 0;
                // (round 28) a car with its weight at the back wears wider tyres there (a 911: 305 mm against 245):
                // stiffer in a turn and a little grippier, so it does not wag its tail at speed. The front of every
                // car is set a touch softer than the back, as makers set road cars up to understeer.
                const stag = Math.max(1, Math.min(1.45, 1 + (0.5 - (p.front || 0.55)) * 2.2));
                this.wAp[i] = ALPHA_PEAK * (w.front ? 1.06 : 1 / stag);
                if (!w.front) this.wMu[i] *= 1 + (stag - 1) * 0.25;
            }
            // Damping of the tyre's deflection at a crawl (where it is a plain spring). It works
            // on the hub nodes, and for a locked wheel through the carrier's joints with the
            // leverage radius / joint spacing, so it is held well inside the explicit limit.
            {
                const w0 = m.wheels[0], bm = body.mass, hh = world.h;
                const k = 1.1 * w0.load * TYRE_C * TYRE_B / (RELAX_X * SLIP_PEAK);
                this.czHub = Math.min(Math.sqrt(k * this.mass / nw), 0.35 * bm[w0.B] / hh);                       // on the hub's centre
                this.czLow = Math.min(this.czHub, 0.35 / (hh * (1 / bm[w0.B] + w0.radius * w0.radius / w0.inertia)));      // through the wheel's spin
            }
            // drivetrain
            const single = m.single;
            this.axles = single ? [[0, -1], [1, -1]] : [[0, 1], [2, 3]];
            this.driven = p.drive === 'F' ? [0] : p.drive === 'R' ? [1] : [0, 1];
            this.share = p.drive === 'A' ? [0.4, 0.6] : p.drive === 'F' ? [1, 0] : [0, 1];
            this.lsd = p.lsd || 0;
            this.ie = Math.max(0.03, Math.min(1.2, p.torque / 1500));
            this.we = p.idle * Math.PI / 30;
            this.gear = 1;
            this.rpm = p.idle;
            this.shiftTimer = 0; this.reverseTimer = 0; this.shiftHold = 0;
            this.tcF = 1;                       // traction control: how much of the throttle it lets through
            this.ratio = p.gears[0] * p.final;
            this.kc = 0;
            this.clutchT = 0; this.engineT = 0;
            this.throttleEff = 0;
            this._setRatio();
            this.steerAngle = 0;
            this.brakeFront = single ? 0.7 : (p.brakeFront || 0.65);
            // outputs
            this.framePos = new Float64Array(3);
            this.frameQuat = new Float64Array([0, 0, 0, 1]);
            this.R = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);   // columns: left, up, forward
            this.vel = new Float64Array(3); this.angVel = new Float64Array(3);
            this.cageLocal = new Float32Array(m.nCage * 3);
            this.cageRest = t.cageRest || new Float32Array(m.nCage * 3);
            this.wheelState = new Float32Array(nw * WS);
            this.partState = new Float32Array(m.parts.length * PS);
            this.partRest = new Float32Array(m.parts.length * 12);     // centroid and two axes of each part at rest
            this.speed = 0; this.forwardSpeed = 0; this.skid = 0; this.load = 0;
            this.impact = 0; this.impactPos = new Float64Array(3);
            this.scrape = 0;
            this.brokeThisTick = 0; this._brokenSeen = 0;
            this.baseDamage = 0;
            this.rollPrev = 0; this.rollRate = 0; this.fallen = false;
            this.c0 = new Float64Array(3);
            this._refRest();
            this.scr = new Float64Array(16);
            this.acc = 0;
            this._frame();
        }

        // ---------------------------------------------------------- placing
        // Wheels on the ground at height y, nose towards yaw (0 looks along +z), at rest.
        place(x, y, z, yaw) {
            const s = Math.sin(yaw / 2), c = Math.cos(yaw / 2);
            this.setPose(x, y + this.template.originY, z, 0, s, 0, c, 0, 0, 0, 0, 0, 0);
        }

        // Position and attitude of the vehicle's frame, its velocity and spin (world axes).
        setPose(px, py, pz, qx, qy, qz, qw, vx, vy, vz, wx, wy, wz) {
            this.body.depen = true;      // (round 20: not left standing inside a wall: softbody.js depenetrate)
            const b = this.body;
            // the first time: the shape it has standing on its wheels; after that: the shape it is in now
            if (this.placed) { if (!this.shape) this.shape = new Float64Array(b.n * 3); this.localPositions(this.shape); }
            this.placed = true;
            b.setTransform(px, py, pz, qx, qy, qz, qw, this.shape || this.template.shape || b.rest);
            const mp = b.massProps(this.scr);
            b.setVelocity(vx, vy, vz, wx, wy, wz, mp[1], mp[2], mp[3]);
            this.wZx.fill(0); this.wZy.fill(0);
            // wheels roll at the speed the vehicle moves
            this._frame();
            const R = this.R, vf = vx * R[6] + vy * R[7] + vz * R[8];
            for (let i = 0; i < this.nw; i++) this.wOmega[i] = vf / this.wR[i];
            // Round 28: the engine too. It kept its speed through a reset (the road, the garage, a mission's place): at
            // 4,700 rpm in third the clutch drove the wheels of the car just set down at rest, and it lurched off at
            // 30 km/h, into whatever was in front (softbody_game.mjs: through a wall). At rest: first gear, idle.
            if (this.params && this.params.gears && this.gear !== undefined) {
                const p = this.params;
                if (Math.abs(vf) < 0.5) { this.gear = 1; this.shiftTimer = 0; this.shiftHold = 0; this.reverseTimer = 0; this._setRatio(); }
                this.we = Math.max(p.idle * Math.PI / 30, Math.min(p.redline * Math.PI / 30, Math.abs(vf / this.wR[0] * this.ratio)));
                if (this.tcF !== undefined) this.tcF = 1;
            }
            if (this.world.env) b.refreshEnv(this.world.env, true);
            this._outputs();
        }

        _refRest() {
            // centroid of the reference nodes in the design shape
            const m = this.meta, rest = this.body.rest, c = this.c0;
            c[0] = c[1] = c[2] = 0;
            for (let i = 0; i < m.refNodes.length; i++) { const n = m.refNodes[i] * 3; c[0] += rest[n]; c[1] += rest[n + 1]; c[2] += rest[n + 2]; }
            c[0] /= m.refNodes.length; c[1] /= m.refNodes.length; c[2] /= m.refNodes.length;
            // parts at rest: centroid and a frame from three of their nodes
            for (let q = 0; q < m.parts.length; q++) this._partFrame(m.parts[q], rest, null, this.partRest, q * 12);
        }

        // A part's centroid and two unit axes, in the frame given by (origin, R) or as stored.
        _partFrame(part, pos, useFrame, out, o) {
            const nd = part.nodes, R = this.R, fp = this.framePos;
            let cx = 0, cy = 0, cz = 0;
            for (let i = 0; i < nd.length; i++) { const n = nd[i] * 3; cx += pos[n]; cy += pos[n + 1]; cz += pos[n + 2]; }
            cx /= nd.length; cy /= nd.length; cz /= nd.length;
            const a = nd[0] * 3, b1 = nd[1] * 3, c = nd[2] * 3;
            let ux = pos[b1] - pos[a], uy = pos[b1 + 1] - pos[a + 1], uz = pos[b1 + 2] - pos[a + 2];
            let vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
            if (useFrame) {
                const x = cx - fp[0], y = cy - fp[1], z = cz - fp[2];
                cx = R[0] * x + R[1] * y + R[2] * z; cy = R[3] * x + R[4] * y + R[5] * z; cz = R[6] * x + R[7] * y + R[8] * z;
                let t0 = R[0] * ux + R[1] * uy + R[2] * uz, t1 = R[3] * ux + R[4] * uy + R[5] * uz, t2 = R[6] * ux + R[7] * uy + R[8] * uz;
                ux = t0; uy = t1; uz = t2;
                t0 = R[0] * vx + R[1] * vy + R[2] * vz; t1 = R[3] * vx + R[4] * vy + R[5] * vz; t2 = R[6] * vx + R[7] * vy + R[8] * vz;
                vx = t0; vy = t1; vz = t2;
            }
            let l = Math.hypot(ux, uy, uz) || 1;
            ux /= l; uy /= l; uz /= l;
            const d = vx * ux + vy * uy + vz * uz;
            vx -= d * ux; vy -= d * uy; vz -= d * uz;
            l = Math.hypot(vx, vy, vz) || 1;
            vx /= l; vy /= l; vz /= l;
            out[o] = cx; out[o + 1] = cy; out[o + 2] = cz;
            out[o + 3] = ux; out[o + 4] = uy; out[o + 5] = uz; out[o + 6] = vx; out[o + 7] = vy; out[o + 8] = vz;
        }

        // ---------------------------------------------------------- frame
        // A rigid frame fitted to the cabin: R's rows are the vehicle's left, up and forward
        // in world axes; framePos is where the vehicle's origin is.
        _frame() {
            const m = this.meta, pos = this.body.pos, R = this.R;
            let xx = 0, xy = 0, xz = 0, zx = 0, zy = 0, zz = 0;
            for (let i = 0; i < m.pairX.length; i += 2) {
                const a = m.pairX[i] * 3, b = m.pairX[i + 1] * 3;
                xx += pos[a] - pos[b]; xy += pos[a + 1] - pos[b + 1]; xz += pos[a + 2] - pos[b + 2];
            }
            for (let i = 0; i < m.pairZ.length; i += 2) {
                const a = m.pairZ[i] * 3, b = m.pairZ[i + 1] * 3;
                zx += pos[a] - pos[b]; zy += pos[a + 1] - pos[b + 1]; zz += pos[a + 2] - pos[b + 2];
            }
            let l = 1 / (Math.sqrt(xx * xx + xy * xy + xz * xz) || 1);
            xx *= l; xy *= l; xz *= l;
            const d = zx * xx + zy * xy + zz * xz;
            zx -= d * xx; zy -= d * xy; zz -= d * xz;
            l = 1 / (Math.sqrt(zx * zx + zy * zy + zz * zz) || 1);
            zx *= l; zy *= l; zz *= l;
            // the front and rear rings of the cabin are not at the same height (the roof slopes), so
            // the line between them is the forward axis turned by a fixed angle about the left axis
            const ca = m.fwdCos, sa = m.fwdSin;
            const ex = zy * xz - zz * xy, ey = zz * xx - zx * xz, ez = zx * xy - zy * xx;
            const fx = ca * zx - sa * ex, fy = ca * zy - sa * ey, fz = ca * zz - sa * ez;
            zx = fx; zy = fy; zz = fz;
            const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;   // up = forward x left
            R[0] = xx; R[1] = xy; R[2] = xz; R[3] = yx; R[4] = yy; R[5] = yz; R[6] = zx; R[7] = zy; R[8] = zz;
            let cx = 0, cy = 0, cz = 0;
            const rn = m.refNodes;
            for (let i = 0; i < rn.length; i++) { const n = rn[i] * 3; cx += pos[n]; cy += pos[n + 1]; cz += pos[n + 2]; }
            cx /= rn.length; cy /= rn.length; cz /= rn.length;
            const c = this.c0, fp = this.framePos;
            fp[0] = cx - (R[0] * c[0] + R[3] * c[1] + R[6] * c[2]);
            fp[1] = cy - (R[1] * c[0] + R[4] * c[1] + R[7] * c[2]);
            fp[2] = cz - (R[2] * c[0] + R[5] * c[1] + R[8] * c[2]);
            // quaternion of the matrix whose columns are left, up, forward
            const m00 = R[0], m10 = R[1], m20 = R[2], m01 = R[3], m11 = R[4], m21 = R[5], m02 = R[6], m12 = R[7], m22 = R[8];
            const q = this.frameQuat, tr = m00 + m11 + m22;
            if (tr > 0) {
                const s = 0.5 / Math.sqrt(tr + 1);
                q[3] = 0.25 / s; q[0] = (m21 - m12) * s; q[1] = (m02 - m20) * s; q[2] = (m10 - m01) * s;
            } else if (m00 > m11 && m00 > m22) {
                const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
                q[3] = (m21 - m12) / s; q[0] = 0.25 * s; q[1] = (m01 + m10) / s; q[2] = (m02 + m20) / s;
            } else if (m11 > m22) {
                const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
                q[3] = (m02 - m20) / s; q[0] = (m01 + m10) / s; q[1] = 0.25 * s; q[2] = (m12 + m21) / s;
            } else {
                const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
                q[3] = (m10 - m01) / s; q[0] = (m02 + m20) / s; q[1] = (m12 + m21) / s; q[2] = 0.25 * s;
            }
        }

        // Every node in the vehicle's frame: out[3n].
        localPositions(out) {
            const pos = this.body.pos, R = this.R, fp = this.framePos;
            for (let i = 0; i < this.body.n * 3; i += 3) {
                const x = pos[i] - fp[0], y = pos[i + 1] - fp[1], z = pos[i + 2] - fp[2];
                out[i] = R[0] * x + R[1] * y + R[2] * z; out[i + 1] = R[3] * x + R[4] * y + R[5] * z; out[i + 2] = R[6] * x + R[7] * y + R[8] * z;
            }
            return out;
        }

        // ---------------------------------------------------------- drivetrain
        _setRatio() {
            const p = this.params;
            const g = this.gear < 0 ? -3.3 : this.gear === 0 ? 0 : p.gears[this.gear - 1];
            this.ratio = g * p.final;
            let iw = 0;
            for (const ax of this.driven) { const a = this.axles[ax]; iw += this.wI[a[0]] + (a[1] >= 0 ? this.wI[a[1]] : 0); }
            const r2 = this.ratio * this.ratio;
            // the clutch as a viscous coupling as stiff as the explicit step allows
            this.kc = r2 > 0 ? 0.5 / (this.world.h * (1 / this.ie + r2 / iw)) : 0;
        }

        gearLabel() { return this.gear < 0 ? 'R' : this.gear === 0 ? 'N' : String(this.gear); }

        // Once per tick: steering, gearbox, aerodynamics, the motorbike's balance.
        preTick(dt) {
            const p = this.params, ctl = this.controls, m = this.meta, body = this.body, R = this.R;
            const vf = body.avx * R[6] + body.avy * R[7] + body.avz * R[8];
            // steering: less lock at speed, eased; positive angle is to the left
            let lock = (m.single ? 0.5 : 0.62) / (1 + Math.abs(vf) / (m.single ? 9 : 14));
            // Round 28: and never more than the road wheels' angle that would ask for more sideways pull than the car can
            // take without tipping (the static rollover threshold, track / 2 cg height, in g, less a margin; at most
            // 1.25 g). A tap of a steering key reaches full lock in a twentieth of a second, and at 100 km/h that lock
            // (12 deg) asked for over 5 g: a van rolled over from a 0.15 s tap and an SUV at 150 km/h, on a straight
            // runway (web/test/cars_ground.mjs straight). Below 18 km/h nothing changes.
            if (!m.single && p.track > 0 && vf * vf > 25) {
                const aMax = G * Math.min(1.25, 0.8 * p.track / (2 * Math.max(0.3, m.cgH)));
                const lim = 2.5 * Math.atan(aMax * m.wheelbase / (vf * vf));      // (2.5: the tyres slip, a car turns well short of the angle of its wheels)
                if (lim < lock) lock = lim;
            }
            const target = -Math.max(-1, Math.min(1, ctl.steer)) * lock;
            const rate = (3.2 + Math.abs(ctl.steer) * 1.5) * dt;
            const ds = target - this.steerAngle;
            this.steerAngle += ds > rate ? rate : ds < -rate ? -rate : ds;
            const shift = (m.single ? 0.16 : 0.20) * (p.wr / 0.33) * Math.sin(this.steerAngle);
            for (let i = 0; i < m.rack.length; i++) {
                const q = m.rack[i];
                body.bL[q.beam] = Math.sqrt((q.dx + shift) * (q.dx + shift) + q.dy * q.dy + q.dz * q.dz);
            }
            // gearbox: an automatic; hold the brake at a standstill for reverse
            let wd = 0;
            for (const ax of this.driven) { const a = this.axles[ax]; wd += this.share[ax] * (a[1] >= 0 ? 0.5 * (this.wOmega[a[0]] + this.wOmega[a[1]]) : this.wOmega[a[0]]); }
            if (this.gear >= 0 && Math.abs(vf) < 0.8 && ctl.brake > 0.5 && ctl.throttle < 0.1) {
                this.reverseTimer += dt;
                if (this.reverseTimer > 0.3) { this.gear = -1; this.reverseTimer = 0; this._setRatio(); }
            } else if (this.gear < 0 && Math.abs(vf) < 0.8 && ctl.throttle > 0.5 && ctl.brake < 0.1) {
                this.reverseTimer += dt;
                if (this.reverseTimer > 0.15) { this.gear = 1; this.reverseTimer = 0; this._setRatio(); }
            } else this.reverseTimer = 0;
            const throttle = this.gear < 0 ? ctl.brake : ctl.throttle;
            const brake = this.gear < 0 ? ctl.throttle : ctl.brake;
            this.shiftTimer = Math.max(0, this.shiftTimer - dt);
            this.shiftHold = Math.max(0, this.shiftHold - dt);
            if (this.gear > 0 && this.shiftTimer === 0 && this.shiftHold === 0) {
                const rpmW = Math.abs(wd * this.ratio) * 30 / Math.PI;
                const up = p.redline * (0.5 + 0.43 * throttle);
                if (rpmW > up && this.gear < p.gears.length) { this.gear++; this.shiftTimer = 0.2; this.shiftHold = 0.8; this._setRatio(); }
                else if (this.gear > 1) {
                    const lower = Math.abs(wd) * p.gears[this.gear - 2] * p.final * 30 / Math.PI;
                    if (lower < p.redline * 0.72 && rpmW < p.redline * (throttle > 0.7 ? 0.55 : 0.33)) { this.gear--; this.shiftTimer = 0.18; this.shiftHold = 0.8; this._setRatio(); }
                }
            }
            this.throttleEff = this.shiftTimer > 0.05 ? 0 : Math.max(0, Math.min(1, throttle)) * (this.damage > 0.8 ? 0.5 : 1);
            if (p.vmax && vf > p.vmax) this.throttleEff *= Math.max(0, 1 - (vf - p.vmax) / 2);       // a governor
            this.load = this.throttleEff;
            // brakes
            const bf = Math.max(0, Math.min(1, brake)) * p.brake * this.mass * G * 1.05;
            for (let i = 0; i < this.nw; i++) {
                const perAxle = this.nw === 2 ? 1 : 2;
                let tq = bf * (this.wFront[i] ? this.brakeFront : 1 - this.brakeFront) / perAxle * this.wR[i];
                if (!this.wFront[i] && ctl.handbrake > 0.5) tq = Math.max(tq, 1.3 * this.wMu[i] * this.wLoad0[i] * this.wR[i]);
                this.wBrake[i] = tq;
            }
            this.handbrake = ctl.handbrake > 0.5;
            // aerodynamics: drag against the motion and downforce along the vehicle's down, shared over the cage by mass
            const ext = body.ext, mass = body.mass;
            const vx = body.avx, vy = body.avy, vz = body.avz, sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
            const cd = p.drag, df = (p.downforce || 0) * sp * sp;
            const fx = -cd * sp * vx - R[3] * df, fy = -cd * sp * vy - R[4] * df, fz = -cd * sp * vz - R[5] * df;
            let mc = 0;
            for (let i = 0; i < m.nCage; i++) mc += mass[i];
            for (let i = 0, j = 0; i < m.nCage; i++, j += 3) {
                const w = mass[i] / mc;
                ext[j] = fx * w; ext[j + 1] = fy * w; ext[j + 2] = fz * w;
            }
            if (m.single) this._balance(dt, vf);
            else this._stability(dt, vf);
        }

        // PERF r12 (the wobble at 150 km/h): stability control. Fast on a rough road a car weaved: its yaw
        // damping falls with speed and a soft rear let it build into a slide, the more so after a long frame
        // (a late tick's worth of the bumps at once). Above 25 m/s a couple about the vertical keeps the yaw
        // rate to what the steering asks for, as an electronic stability system would through the brakes; it
        // never exceeds a fifth of what the tyres could give, so a crash, a handbrake turn or a jump is left
        // alone (and with a wheel off the ground, or on its side, it does nothing). Below 90 km/h it is off: the
        // car drives exactly as before.
        _stability(dt, vf) {
            const sp = vf < 0 ? -vf : vf;
            if (sp < 25 || this.handbrake) return;
            const R = this.R;
            if (R[4] < 0.75) return;
            let on = 0;
            for (let i = 0; i < this.nw; i++) if (this.wGround[i]) on++;
            if (on < this.nw) return;
            const m = this.meta, body = this.body, pos = body.pos, mass = body.mass, ext = body.ext;
            const want = vf * Math.tan(this.steerAngle) / m.wheelbase;
            const ux = R[3], uy = R[4], uz = R[5], av = this.angVel;
            const yaw = av[0] * ux + av[1] * uy + av[2] * uz;
            let cx = 0, cy = 0, cz = 0, mc = 0;
            for (let i = 0, k = 0; i < m.nCage; i++, k += 3) { const w = mass[i]; cx += pos[k] * w; cy += pos[k + 1] * w; cz += pos[k + 2] * w; mc += w; }
            if (!(mc > 0)) return;
            cx /= mc; cy /= mc; cz /= mc;
            let yawI = 0;
            for (let i = 0, k = 0; i < m.nCage; i++, k += 3) {
                const rx = pos[k] - cx, ry = pos[k + 1] - cy, rz = pos[k + 2] - cz;
                const e = rx * ux + ry * uy + rz * uz;
                yawI += mass[i] * (rx * rx + ry * ry + rz * rz - e * e);
            }
            if (!(yawI > 0)) return;
            const k = 4 * Math.min(1, (sp - 25) / 10);                        // 1/s: from 25 m/s (90 km/h), full from 35 m/s (126 km/h)
            let beta = k * (want - yaw);
            const bl = this.mass * G * 0.2 * m.wheelbase * 0.5 / yawI;        // a fifth of the grip, at half the wheelbase
            if (beta > bl) beta = bl; else if (beta < -bl) beta = -bl;
            const wx = ux * beta, wy = uy * beta, wz = uz * beta;
            for (let i = 0, k3 = 0; i < m.nCage; i++, k3 += 3) {
                const rx = pos[k3] - cx, ry = pos[k3 + 1] - cy, rz = pos[k3 + 2] - cz, f = mass[i];
                ext[k3] += f * (wy * rz - wz * ry); ext[k3 + 1] += f * (wz * rx - wx * rz); ext[k3 + 2] += f * (wx * ry - wy * rx);
            }
        }

        // A motorbike stays up because its rider balances it. Here a couple on the frame does
        // that: it leans the bike to the angle the turn asks for and holds it there. This is
        // an outside torque (a rider would get it from the ground through the steering).
        _balance(dt, vf) {
            const m = this.meta, body = this.body, R = this.R, ext = body.ext, pos = body.pos, mass = body.mass;
            const roll = Math.atan2(R[1], R[4]);                       // positive: left side up (leaning right)
            const lean = Math.max(-0.7, Math.min(0.7, Math.atan(vf * vf * Math.tan(this.steerAngle) / (m.wheelbase * G))));
            const err = roll + lean;
            // the roll rate, smoothed: the frame's own flexing must not come back as a command
            this.rollRate += ((roll - this.rollPrev) / dt - this.rollRate) * Math.min(1, dt / 0.04);
            this.rollPrev = roll;
            // not once it is lying down or has crashed, and never more than a rider could manage
            if (R[4] < 0.3 || Math.abs(err) > 0.9 || body.hitMax > 4) this.fallen = true;
            else if (this.fallen && Math.abs(err) < 0.15 && this.speed < 1) this.fallen = false;
            // spread over every node as a rigid turn about the forward axis through the centre of
            // mass, so that it leans the bike and does not twist it
            const mp = body.massProps(this.scr);
            const cx = mp[1], cy = mp[2], cz = mp[3], zx = R[6], zy = R[7], zz = R[8];
            const ux = R[3], uy = R[4], uz = R[5];
            let inertia = 0, yawI = 0;
            for (let i = 0, k = 0; i < body.n; i++, k += 3) {
                const rx = pos[k] - cx, ry = pos[k + 1] - cy, rz = pos[k + 2] - cz;
                const d = rx * zx + ry * zy + rz * zz, e = rx * ux + ry * uy + rz * uz;
                inertia += mass[i] * (rx * rx + ry * ry + rz * rz - d * d);
                yawI += mass[i] * (rx * rx + ry * ry + rz * rz - e * e);
            }
            const kp = this.mass * G * m.cgH * 6, kd = 2 * 0.8 * Math.sqrt(kp * inertia);
            const lim = this.mass * G * m.cgH * 1.2;
            let tq = this.fallen ? 0 : -kp * err - kd * this.rollRate;
            if (tq > lim) tq = lim; else if (tq < -lim) tq = -lim;
            const alpha = tq / inertia;
            // and the rider keeps it on the line the steering asks for (a weave at speed is damped)
            const want = vf * Math.tan(this.steerAngle) / m.wheelbase;
            const av = this.angVel, yaw = av[0] * ux + av[1] * uy + av[2] * uz;
            let beta = this.fallen ? 0 : 8 * (want - yaw);
            const bl = this.mass * G * 0.5 / yawI;
            if (beta > bl) beta = bl; else if (beta < -bl) beta = -bl;
            const wx = zx * alpha + ux * beta, wy = zy * alpha + uy * beta, wz = zz * alpha + uz * beta;
            for (let i = 0, k = 0; i < body.n; i++, k += 3) {
                const rx = pos[k] - cx, ry = pos[k + 1] - cy, rz = pos[k + 2] - cz;
                const f = mass[i];
                const fx = f * (wy * rz - wz * ry), fy = f * (wz * rx - wx * rz), fz = f * (wx * ry - wy * rx);
                if (i < m.nCage) { ext[k] += fx; ext[k + 1] += fy; ext[k + 2] += fz; } else { ext[k] = fx; ext[k + 1] = fy; ext[k + 2] = fz; }
            }
        }

        // Every sub-step: engine, clutch, differentials, wheels and tyres.
        forces(h) {
            const p = this.params, body = this.body, pos = body.pos, vel = body.vel, frc = body.frc;
            const wOmega = this.wOmega, wT = this.wT, axles = this.axles, share = this.share;
            // ---- engine and clutch
            let wd = 0;
            for (let d = 0; d < this.driven.length; d++) {
                const ax = this.driven[d], a = axles[ax];
                wd += share[ax] * (a[1] >= 0 ? 0.5 * (wOmega[a[0]] + wOmega[a[1]]) : wOmega[a[0]]);
            }
            const idle = p.idle * 0.10472, red = p.redline * 0.10472;
            let we = this.we;
            const x = we / red;
            // (round 28) the torque curve by kind of engine, as vehicles/car.js has it: electric flat, turbo flat from low revs,
            // diesel early, naturally aspirated building to a peak high up; the old curve for a vehicle that names none
            const cv = p.curve;
            // (round 30) an engine of the garage's engine designer brings its own torque curve: torque as a share of the
            // peak at rpm / red line 0 .. 1.05 (vehicles/carbuild.js torqueTable)
            const tq = p.tqTab;
            const curve = tq ? (() => { const f = Math.min(1, Math.max(0, x / 1.05)) * (tq.length - 1), i = Math.floor(f); return i >= tq.length - 1 ? tq[tq.length - 1] : tq[i] + (tq[i + 1] - tq[i]) * (f - i); })()
                : cv === 'e' ? 1
                : cv === 't' ? (x < 0.18 ? 0.6 : x < 0.32 ? 0.6 + 0.4 * (x - 0.18) / 0.14 : x < 0.75 ? 1 : 1 - (x - 0.75) * 0.9)
                : cv === 'd' ? (x < 0.3 ? 0.7 + 0.3 * x / 0.3 : x < 0.6 ? 1 : 1 - (x - 0.6) * 0.9)
                : cv === 'n' ? (x < 0.6 ? 0.72 + 0.28 * (x / 0.6) : x < 0.8 ? 1 : 1 - (x - 0.8) * 0.8)
                : x < 0.55 ? 0.62 + 0.38 * (x / 0.55) : x < 0.78 ? 1 : 1 - (x - 0.78) * 1.1;
            // traction control: ease the throttle while a driven wheel slips past the grip peak (it used to allow
            // 0.16 against a peak at 0.10: past the peak the wheel that slips more grips less, and a car pulling
            // away at full throttle turned with the slightest difference between its driven wheels)
            let th = this.throttleEff;
            if (p.tc !== false) {
                let sl = 0;
                for (let d = 0; d < this.driven.length; d++) {
                    const a = axles[this.driven[d]];
                    const s0 = this.wSlip[a[0]] * (this.ratio < 0 ? -1 : 1), s1 = a[1] >= 0 ? this.wSlip[a[1]] * (this.ratio < 0 ? -1 : 1) : 0;
                    if (s0 > sl) sl = s0;
                    if (s1 > sl) sl = s1;
                }
                // (and on two wheels: while the front one is about to leave the road)
                const wheelie = this.nw === 2 && this.wFz[0] < 0.3 * this.wLoad0[0];
                let f = this.tcF + (sl > 0.10 || wheelie ? -14 * h : 5 * h);
                if (f < 0.05) f = 0.05; else if (f > 1) f = 1;
                this.tcF = f;
                th *= f;
            }
            let te = we > red ? 0 : Math.min(p.torque * curve, p.power / Math.max(we, 1)) * th;
            te -= (0.05 + 0.11 * x) * p.torque * (1 - th);                         // pumping and friction: engine braking
            if (we < idle * 1.05) te += Math.min(0.5 * p.torque, (idle * 1.05 - we) * 0.03 * p.torque);   // idle governor
            const engage = this.shiftTimer > 0 || this.ratio === 0 ? 0 : Math.max(0, Math.min(1, (we - 1.15 * idle) / (1.2 * idle)));
            const cap = 1.6 * p.torque * engage;
            let tc = this.kc * (we - wd * this.ratio);
            if (tc > cap) tc = cap; else if (tc < -cap) tc = -cap;
            we += h * (te - tc) / this.ie;
            if (we < idle * 0.5) we = idle * 0.5;
            this.we = we; this.clutchT = tc; this.engineT = te;
            const tax = tc * this.ratio * 0.9;
            // ---- differentials
            for (let i = 0; i < this.nw; i++) wT[i] = 0;
            let tFront = tax * share[0], tRear = tax * share[1];
            if (this.driven.length === 2) {
                // centre differential with a viscous lock
                const a = axles[0], c = axles[1];
                const wf = a[1] >= 0 ? 0.5 * (wOmega[a[0]] + wOmega[a[1]]) : wOmega[a[0]], wr = c[1] >= 0 ? 0.5 * (wOmega[c[0]] + wOmega[c[1]]) : wOmega[c[0]];
                let tl = 60 * (wf - wr);
                const lim = 0.5 * Math.abs(tax) + 80;
                if (tl > lim) tl = lim; else if (tl < -lim) tl = -lim;
                tFront -= tl; tRear += tl;
            }
            for (let ax = 0; ax < 2; ax++) {
                const t = ax === 0 ? tFront : tRear, a = axles[ax];
                if (t === 0 && share[ax] === 0) continue;
                if (a[1] < 0) { wT[a[0]] = t; continue; }
                let tl = 0;
                if (this.lsd > 0) {
                    tl = 120 * (wOmega[a[0]] - wOmega[a[1]]);
                    const lim = this.lsd * Math.abs(t) + 40;
                    if (tl > lim) tl = lim; else if (tl < -lim) tl = -lim;
                } else if (p.tc !== false && t !== 0) {
                    // An open differential under traction control: the control brakes a driven wheel that slips
                    // more than the other, so its torque goes to the other. Without it, a wheel that slipped
                    // past the peak ran away with any difference at all (a crossfall of 0.07 deg was enough):
                    // it spun up, the other pushed, and the car turned as it pulled away, which is the
                    // "whenever I drive, the car leans to one side" of web/test/straight.test.mjs.
                    const sg = this.ratio < 0 ? -1 : 1;
                    const s0 = this.wSlip[a[0]] * sg, s1 = this.wSlip[a[1]] * sg, d = s0 - s1;
                    if ((s0 > 0.4 * SLIP_PEAK || s1 > 0.4 * SLIP_PEAK) && (d > 0.004 || d < -0.004)) {
                        // Round 28: the brake acts on the difference in how fast each wheel spins PAST rolling
                        // (rad/s), as a damper, not as a share switched on the slip ratio: the share overshot on a
                        // light, torquey axle (the empty van in first gear, the pickup): the two wheels took turns
                        // to slip, 3 rad/s apart, and the car shook as it pulled away. The rolling difference of a
                        // corner (the outer wheel runs faster) is left out, so the car still turns freely.
                        tl = 120 * (this.wSpin[a[0]] - this.wSpin[a[1]]);
                        const lim = 0.45 * Math.abs(t);
                        if (tl > lim) tl = lim; else if (tl < -lim) tl = -lim;
                    }
                }
                wT[a[0]] = 0.5 * t - tl; wT[a[1]] = 0.5 * t + tl;
            }
            // ---- wheels
            const surf = body.surfGrip;
            for (let w = 0; w < this.nw; w++) {
                const a = this.wA[w], b = this.wB[w], cw = this.wCw[w], sgn = this.wSx[w];
                let ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
                const ul = Math.sqrt(ux * ux + uy * uy + uz * uz);
                if (ul < 1e-6) continue;
                ux /= ul; uy /= ul; uz /= ul;
                const ex = ux * sgn, ey = uy * sgn, ez = uz * sgn;                 // the axle, pointing to the vehicle's left
                const cx = pos[a] + (pos[b] - pos[a]) * cw, cy = pos[a + 1] + (pos[b + 1] - pos[a + 1]) * cw, cz = pos[a + 2] + (pos[b + 2] - pos[a + 2]) * cw;
                const vx = vel[a] + (vel[b] - vel[a]) * cw, vy = vel[a + 1] + (vel[b + 1] - vel[a + 1]) * cw, vz = vel[a + 2] + (vel[b + 2] - vel[a + 2]) * cw;
                const burst = this.wBurst[w];
                const rad = burst ? this.wR[w] * 0.72 : this.wR[w];
                let omega = wOmega[w];
                const iw = this.wI[w];
                let fz = 0, fxl = 0, fyl = 0, react = 0;
                let nx = 0, ny = 1, nz = 0, tx = 0, ty = 0, tz = 1, sx = 1, sy = 0, sz = 0, dx = 0, dy = -1, dz = 0;
                let contact = false;
                // the hub carrier's own turning rate about the axle, from its upper and lower joints:
                // the brake works on the wheel's spin relative to it (a locked wheel turns with it)
                const u = this.wU[w], lo = this.wLo[w];
                const kx = pos[u] - pos[lo], ky = pos[u + 1] - pos[lo + 1], kz = pos[u + 2] - pos[lo + 2];
                const kk = kx * kx + ky * ky + kz * kz;
                const wk = ((vel[u] - vel[lo]) * (ey * kz - ez * ky) + (vel[u + 1] - vel[lo + 1]) * (ez * kx - ex * kz) + (vel[u + 2] - vel[lo + 2]) * (ex * ky - ey * kx)) / kk;
                if (body.patchOk) {
                    body.groundSample(cx, cz);
                    nx = body.snx; ny = body.sny; nz = body.snz;
                    const ne = nx * ex + ny * ey + nz * ez;
                    dx = -(nx - ne * ex); dy = -(ny - ne * ey); dz = -(nz - ne * ez);     // down, in the plane of the wheel
                    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
                    if (dl > 0.25) {
                        dx /= dl; dy /= dl; dz /= dl;
                        const px = cx + dx * rad, py = cy + dy * rad, pz = cz + dz * rad;
                        body.groundSample(px, pz);
                        nx = body.snx; ny = body.sny; nz = body.snz;
                        const defl = (body.sh - py) * ny;
                        if (defl > 0) {
                            contact = true;
                            // forwards along the ground, and to the left
                            // Round 30: a rear tyre takes its heading from the body, plus the wheel's own toe as it
                            // stands over about a second. The rear hub's toe link is a beam only as stiff as the
                            // sub-step allows: under the side force of a fast straight the rear wheels steered
                            // themselves by up to 6 degrees (a real car: well under half a degree), and from about
                            // 250 km/h that self-steer fed the car's own sway: it weaved, +-0.47 rad/s at 1.7 Hz,
                            // until it spun (REPORT-sbs-r28-fixes.md 4.15; REPORT-sbs-r30-physics.md). A toe that
                            // lasts (a wheel bent in a crash) still steers the car after that second; a flutter
                            // cannot. The front wheels keep their own heading: steering, rack and bent tie rods.
                            let qx = ex, qy = ey, qz = ez;
                            if (!this.wFront[w] && !this.meta.single) {
                                const R = this.R;
                                const al = ex * R[0] + ey * R[1] + ez * R[2];
                                if (al > 0.7) {
                                    const au = ex * R[3] + ey * R[4] + ez * R[5], af = ex * R[6] + ey * R[7] + ez * R[8];
                                    const toe = this.wToe[w] += (af / al - this.wToe[w]) * h * TOE_RATE;
                                    qx = al * (R[0] + toe * R[6]) + au * R[3]; qy = al * (R[1] + toe * R[7]) + au * R[4]; qz = al * (R[2] + toe * R[8]) + au * R[5];
                                }
                            }
                            tx = qy * nz - qz * ny; ty = qz * nx - qx * nz; tz = qx * ny - qy * nx;
                            const tl = 1 / Math.sqrt(tx * tx + ty * ty + tz * tz);
                            tx *= tl; ty *= tl; tz *= tl;
                            sx = ny * tz - nz * ty; sy = nz * tx - nx * tz; sz = nx * ty - ny * tx;
                            const vn = vx * nx + vy * ny + vz * nz;
                            const vl = vx * tx + vy * ty + vz * tz;
                            // sideways speed of the contact patch: the centre's plus what the wheel's lean rate adds
                            const lean = sgn * ((vel[b] - vel[a]) * nx + (vel[b + 1] - vel[a + 1]) * ny + (vel[b + 2] - vel[a + 2]) * nz) / ul;
                            const vs = vx * sx + vy * sy + vz * sz + rad * lean;
                            const kt = burst ? this.wKt[w] * 2.5 : this.wKt[w];
                            fz = kt * defl - this.wCt[w] * vn;
                            if (fz < 0) fz = 0;
                            this.wDefl[w] = defl;
                            // load-sensitive grip
                            const f0 = this.wLoad0[w];
                            let mu = this.wMu[w] * surf * (1 - 0.12 * (fz / f0 - 1));
                            const mu0 = this.wMu[w] * surf;
                            if (mu < 0.6 * mu0) mu = 0.6 * mu0; else if (mu > 1.15 * mu0) mu = 1.15 * mu0;
                            if (burst) mu *= 0.45;
                            // tyre deflection follows the slip speed and relaxes with distance rolled
                            const wr = omega * rad;
                            const vr = Math.max(vl < 0 ? -vl : vl, wr < 0 ? -wr : wr);
                            const vsx = vl - wr;
                            let zx = this.wZx[w], zy = this.wZy[w];
                            zx += h * (-vsx - vr * zx / RELAX_X);
                            zy += h * (-vs - vr * zy / RELAX_Y);
                            let sxn = zx / (RELAX_X * SLIP_PEAK), syn = zy / (RELAX_Y * this.wAp[w]);
                            let sig = Math.sqrt(sxn * sxn + syn * syn);
                            if (sig > 4) { const q = 4 / sig; zx *= q; zy *= q; sxn *= q; syn *= q; sig = 4; }
                            this.wZx[w] = zx; this.wZy[w] = zy;
                            if (sig > 1e-9) {
                                const f = mu * fz * Math.sin(TYRE_C * Math.atan(TYRE_B * sig)) / sig;
                                fxl = f * sxn; fyl = f * syn;
                            }
                            // (round 28) pulling, a tyre grips about a tenth harder than it does sideways (the friction ellipse, as vehicles/car.js)
                            const eL = fxl * vl > 0 && vr > 1.5 ? 1.1 : 1;
                            fxl *= eL;
                            // at a crawl the deflection is a spring: damp it
                            // (sideways as a dashpot between the hub's centre and the road: taken at the
                            // patch its leverage on the two axle nodes would break the stability rule)
                            // (lengthways for a locked wheel in the same way; for a turning one through its spin)
                            const lw = vr < 3 ? 1 - vr / 3 : 0;
                            let fd = 0, fdx = 0;
                            if (lw > 0) {
                                const q = lw * Math.sqrt(fz / f0);
                                if (this.wLocked[w]) fdx = -q * this.czHub * vl; else fxl -= q * this.czLow * vsx;
                                fd = -q * this.czHub * (vx * sx + vy * sy + vz * sz);
                            }
                            const lim = mu * fz, ft = Math.sqrt((fxl + fdx) * (fxl + fdx) / (eL * eL) + (fyl + fd) * (fyl + fd));
                            if (ft > lim) { const q = lim / ft; fxl *= q; fyl *= q; fd *= q; fdx *= q; }
                            // rolling resistance
                            const rr = (burst ? 0.12 : 0.012) * fz * (vl > 0.5 ? 1 : vl < -0.5 ? -1 : vl * 2);
                            // what the picture and the sound want to know
                            this.wSlip[w] = vr > 0.5 ? -vsx / vr : 0;
                            this.wSpin[w] = -vsx / rad;                     // spin past rolling, rad/s (round 28: the open differential's control)
                            this.wAlpha[w] = vr > 0.5 ? Math.atan2(-vs, vr) : 0;
                            const sk = sig > 1 ? (sig - 1) * 0.6 : 0;
                            this.wSkid[w] = (vr > 2 ? (sk > 1 ? 1 : sk) : 0);
                            // forces on the hub: at the centre, and the moment about it shared between the axle's two nodes
                            const Fx = nx * fz + tx * (fxl - rr) + sx * fyl, Fy = ny * fz + ty * (fxl - rr) + sy * fyl, Fz = nz * fz + tz * (fxl - rr) + sz * fyl;
                            let mx = rad * (dy * Fz - dz * Fy), my = rad * (dz * Fx - dx * Fz), mz = rad * (dx * Fy - dy * Fx);
                            const me = mx * ex + my * ey + mz * ez;
                            mx -= me * ex; my -= me * ey; mz -= me * ez;
                            const il = 1 / ul;
                            const gx = (my * uz - mz * uy) * il, gy = (mz * ux - mx * uz) * il, gz = (mx * uy - my * ux) * il;
                            const Dx = Fx + sx * fd + tx * fdx, Dy = Fy + sy * fd + ty * fdx, Dz = Fz + sz * fd + tz * fdx;
                            frc[a] += Dx * (1 - cw) - gx; frc[a + 1] += Dy * (1 - cw) - gy; frc[a + 2] += Dz * (1 - cw) - gz;
                            frc[b] += Dx * cw + gx; frc[b + 1] += Dy * cw + gy; frc[b + 2] += Dz * cw + gz;
                            // overload bursts the tyre
                            if (fz > 4.5 * f0 + 4000 && !burst) this.wBurst[w] = 1;
                        }
                    }
                }
                if (!contact) {
                    this.wDefl[w] = 0;
                    this.wZx[w] *= 0.98; this.wZy[w] *= 0.98;
                    this.wSlip[w] = 0; this.wSpin[w] = 0; this.wAlpha[w] = 0; this.wSkid[w] = 0;
                }
                this.wGround[w] = contact ? 1 : 0;
                this.wFz[w] = fz;
                // ---- spin: drive torque, the tyre's reaction, then the brake (which can lock the wheel)
                const free = omega + h * (wT[w] - fxl * rad) / iw;
                let tb = this.wBrake[w];
                // ABS: let go when the wheel is about to lock, hold on again when it rolls
                if (tb > 0 && p.abs !== false && !(this.handbrake && !this.wFront[w])) {
                    const vl = vx * tx + vy * ty + vz * tz;
                    let ab = this.wAbs[w];
                    if (contact && (vl > 2.5 || vl < -2.5)) {
                        const sl = (omega * rad - vl) / (vl < 0 ? -vl : vl) * (vl < 0 ? -1 : 1);
                        if (sl < -0.2) ab -= h * 30; else if (sl > -0.12) ab += h * 10;
                        if (ab < 0.05) ab = 0.05; else if (ab > 1) ab = 1;
                    } else ab = 1;
                    this.wAbs[w] = ab;
                    tb *= ab;
                } else this.wAbs[w] = 1;
                const rel = free - wk;
                const need = (rel < 0 ? -rel : rel) * iw / h;
                this.wLocked[w] = need <= tb ? 1 : 0;
                if (need <= tb) { react = wT[w] - fxl * rad; omega = wk; } else { const q = rel > 0 ? 1 : -1; omega = free - q * tb * h / iw; react = q * tb; }
                wOmega[w] = omega;
                // the brake's reaction turns the hub carrier: a couple on its upper and lower joints
                if (react !== 0) {
                    const q = react / kk;
                    const gx = (ey * kz - ez * ky) * q, gy = (ez * kx - ex * kz) * q, gz = (ex * ky - ey * kx) * q;
                    frc[u] += gx; frc[u + 1] += gy; frc[u + 2] += gz;
                    frc[lo] -= gx; frc[lo + 1] -= gy; frc[lo + 2] -= gz;
                }
                // the drive torque's reaction: on the subframe that carries the final drive (its front
                // and rear pivots), or for a motorbike on the engine
                const td = wT[w];
                if (td !== 0) {
                    const f = this.wRa[w], r = this.wRb[w];
                    const jx = pos[f] - pos[r], jy = pos[f + 1] - pos[r + 1], jz = pos[f + 2] - pos[r + 2];
                    const q = -td / (jx * jx + jy * jy + jz * jz);
                    const gx = (ey * jz - ez * jy) * q, gy = (ez * jx - ex * jz) * q, gz = (ex * jy - ey * jx) * q;
                    frc[f] += gx; frc[f + 1] += gy; frc[f + 2] += gz;
                    frc[r] -= gx; frc[r + 1] -= gy; frc[r + 2] -= gz;
                }
            }
        }

        // Once per tick, after the sub-steps: the frame and everything the game reads.
        postTick(dt) {
            for (let i = 0; i < this.nw; i++) this.wAngle[i] += this.wOmega[i] * dt;
            this._frame();
            this._outputs();
            const body = this.body;
            this.impact = body.hitMax;
            this.impactPos[0] = body.hitX; this.impactPos[1] = body.hitY; this.impactPos[2] = body.hitZ;
            this.scrape = body.scrape;
            this.brokeThisTick = body.brokenCount - this._brokenSeen;
            this._brokenSeen = body.brokenCount;
        }

        _outputs() {
            const m = this.meta, body = this.body, pos = body.pos, R = this.R, fp = this.framePos;
            // velocity of the centre of mass and the spin of the cabin
            const mp = body.massProps(this.scr);
            const M = mp[0], cx = mp[1], cy = mp[2], cz = mp[3];
            this.vel[0] = mp[4] / M; this.vel[1] = mp[5] / M; this.vel[2] = mp[6] / M;
            this._spin(cx, cy, cz);
            this.speed = Math.hypot(this.vel[0], this.vel[1], this.vel[2]);
            this.forwardSpeed = this.vel[0] * R[6] + this.vel[1] * R[7] + this.vel[2] * R[8];
            this.rpm = this.we * 30 / Math.PI;
            // cage in the vehicle's frame
            const cl = this.cageLocal;
            for (let i = 0; i < m.nCage * 3; i += 3) {
                const x = pos[i] - fp[0], y = pos[i + 1] - fp[1], z = pos[i + 2] - fp[2];
                cl[i] = R[0] * x + R[1] * y + R[2] * z; cl[i + 1] = R[3] * x + R[4] * y + R[5] * z; cl[i + 2] = R[6] * x + R[7] * y + R[8] * z;
            }
            // wheels: hub centre and axle in the frame, steer angle, spin, slip
            const ws = this.wheelState;
            let skid = 0;
            for (let w = 0, o = 0; w < this.nw; w++, o += WS) {
                const a = this.wA[w], b = this.wB[w], cw = this.wCw[w], sgn = this.wSx[w];
                const x = pos[a] + (pos[b] - pos[a]) * cw - fp[0], y = pos[a + 1] + (pos[b + 1] - pos[a + 1]) * cw - fp[1], z = pos[a + 2] + (pos[b + 2] - pos[a + 2]) * cw - fp[2];
                ws[o] = R[0] * x + R[1] * y + R[2] * z; ws[o + 1] = R[3] * x + R[4] * y + R[5] * z; ws[o + 2] = R[6] * x + R[7] * y + R[8] * z;
                let ux = (pos[b] - pos[a]) * sgn, uy = (pos[b + 1] - pos[a + 1]) * sgn, uz = (pos[b + 2] - pos[a + 2]) * sgn;
                const l = 1 / (Math.hypot(ux, uy, uz) || 1);
                ux *= l; uy *= l; uz *= l;
                const ax = R[0] * ux + R[1] * uy + R[2] * uz, ay = R[3] * ux + R[4] * uy + R[5] * uz, az = R[6] * ux + R[7] * uy + R[8] * uz;
                ws[o + 3] = ax; ws[o + 4] = ay; ws[o + 5] = az;
                ws[o + 6] = Math.atan2(-az, ax);            // steer: positive to the left
                ws[o + 7] = this.wAngle[w];
                ws[o + 8] = this.wOmega[w];
                ws[o + 9] = this.wSlip[w];
                ws[o + 10] = this.wAlpha[w];
                ws[o + 11] = this.wFz[w];
                ws[o + 12] = this.wSkid[w];
                ws[o + 13] = this.wBurst[w] ? 2 : this.wGround[w];
                if (this.wSkid[w] > skid) skid = this.wSkid[w];
            }
            this.skid = skid;
            // parts: attached, open or gone, and how they have moved
            const ps = this.partState, pr = this.partRest, s = this.scr;
            for (let q = 0, o = 0; q < m.parts.length; q++, o += PS) {
                const part = m.parts[q];
                // (round 18: a bumper on the 100-node lattice hangs on ten mounts; with eight of them gone it is off,
                // the last two are squashed in the crushed nose and would never break)
                const hc = body.gCount[part.hinge], hinge = body.gBroken[part.hinge] >= (part.name.startsWith('bumper') ? Math.ceil(0.8 * hc) : hc);
                const latch = part.latch >= 0 && body.gBroken[part.latch] >= body.gCount[part.latch];
                ps[o] = hinge ? 2 : latch ? 1 : 0;
                this._partFrame(part, pos, true, s, 0);
                ps[o + 1] = s[0]; ps[o + 2] = s[1]; ps[o + 3] = s[2];
                // rotation taking the rest axes (u0, v0, u0 x v0) to the axes now
                const r = q * 12;
                const u0x = pr[r + 3], u0y = pr[r + 4], u0z = pr[r + 5], v0x = pr[r + 6], v0y = pr[r + 7], v0z = pr[r + 8];
                const w0x = u0y * v0z - u0z * v0y, w0y = u0z * v0x - u0x * v0z, w0z = u0x * v0y - u0y * v0x;
                const ux = s[3], uy = s[4], uz = s[5], vx = s[6], vy = s[7], vz = s[8];
                const wx = uy * vz - uz * vy, wy = uz * vx - ux * vz, wz = ux * vy - uy * vx;
                const m00 = ux * u0x + vx * v0x + wx * w0x, m01 = ux * u0y + vx * v0y + wx * w0y, m02 = ux * u0z + vx * v0z + wx * w0z;
                const m10 = uy * u0x + vy * v0x + wy * w0x, m11 = uy * u0y + vy * v0y + wy * w0y, m12 = uy * u0z + vy * v0z + wy * w0z;
                const m20 = uz * u0x + vz * v0x + wz * w0x, m21 = uz * u0y + vz * v0y + wz * w0y, m22 = uz * u0z + vz * v0z + wz * w0z;
                const tr = m00 + m11 + m22;
                let qx, qy, qz, qw;
                if (tr > 0) { const k = 0.5 / Math.sqrt(tr + 1); qw = 0.25 / k; qx = (m21 - m12) * k; qy = (m02 - m20) * k; qz = (m10 - m01) * k; }
                else if (m00 > m11 && m00 > m22) { const k = 2 * Math.sqrt(1 + m00 - m11 - m22); qw = (m21 - m12) / k; qx = 0.25 * k; qy = (m01 + m10) / k; qz = (m02 + m20) / k; }
                else if (m11 > m22) { const k = 2 * Math.sqrt(1 + m11 - m00 - m22); qw = (m02 - m20) / k; qx = (m01 + m10) / k; qy = 0.25 * k; qz = (m12 + m21) / k; }
                else { const k = 2 * Math.sqrt(1 + m22 - m00 - m11); qw = (m10 - m01) / k; qx = (m02 + m20) / k; qy = (m12 + m21) / k; qz = 0.25 * k; }
                ps[o + 4] = qx; ps[o + 5] = qy; ps[o + 6] = qz; ps[o + 7] = qw;
            }
        }

        // Spin of the whole vehicle about its centre of mass: w = I^-1 L.
        _spin(cx, cy, cz) {
            const body = this.body, pos = body.pos, vel = body.vel, mass = body.mass;
            const vx0 = this.vel[0], vy0 = this.vel[1], vz0 = this.vel[2];
            let lx = 0, ly = 0, lz = 0, ixx = 0, iyy = 0, izz = 0, ixy = 0, ixz = 0, iyz = 0;
            for (let i = 0, j = 0; i < body.n; i++, j += 3) {
                const w = mass[i];
                const rx = pos[j] - cx, ry = pos[j + 1] - cy, rz = pos[j + 2] - cz;
                const vx = vel[j] - vx0, vy = vel[j + 1] - vy0, vz = vel[j + 2] - vz0;
                lx += w * (ry * vz - rz * vy); ly += w * (rz * vx - rx * vz); lz += w * (rx * vy - ry * vx);
                ixx += w * (ry * ry + rz * rz); iyy += w * (rx * rx + rz * rz); izz += w * (rx * rx + ry * ry);
                ixy -= w * rx * ry; ixz -= w * rx * rz; iyz -= w * ry * rz;
            }
            const a = iyy * izz - iyz * iyz, b = ixz * iyz - ixy * izz, c = ixy * iyz - ixz * iyy;
            const det = ixx * a + ixy * b + ixz * c;
            const av = this.angVel;
            if (Math.abs(det) < 1e-9) { av[0] = av[1] = av[2] = 0; return; }
            const id = 1 / det;
            av[0] = (a * lx + b * ly + c * lz) * id;
            av[1] = (b * lx + (ixx * izz - ixz * ixz) * ly + (ixy * ixz - ixx * iyz) * lz) * id;
            av[2] = (c * lx + (ixy * ixz - ixx * iyz) * ly + (ixx * iyy - ixy * ixy) * lz) * id;
            this.inertia = iyy;
        }

        // ---------------------------------------------------------- damage
        // 0 (as new) to 1 (a wreck): bent metal against the energy of a 70 km/h crash, plus broken beams.
        get damage() {
            const b = this.body;
            const e = b.plastic / (0.5 * this.mass * 19.4 * 19.4);
            const d = 0.75 * (1 - Math.exp(-2.2 * e)) + 0.25 * Math.min(1, b.brokenCount / 60) + this.baseDamage;
            return d > 1 ? 1 : d;
        }

        // How many beams are bent for good: their rest length is no longer the one they were built with (by more
        // than half a percent; the steering's own beams, whose rest length the rack moves, are not counted).
        // Counted again only when more metal has bent since the last time.
        bentCount() {
            const b = this.body;
            if (this._bentAt === b.plastic) return this._bent;
            if (!this._rackSet) { this._rackSet = new Uint8Array(b.nb); for (let q = 0; q < this.meta.rack.length; q++) this._rackSet[this.meta.rack[q].beam] = 1; }
            const bL = b.bL, bL0 = b.bL0, bBroken = b.bBroken, bYield = b.bYield, rack = this._rackSet;
            let n = 0;
            for (let i = 0; i < b.nb; i++) {
                if (bBroken[i] || rack[i] || !(bYield[i] > 0)) continue;
                const d = bL[i] - bL0[i];
                if (d > 0.005 * bL0[i] || d < -0.005 * bL0[i]) n++;
            }
            this._bentAt = b.plastic; this._bent = n;
            return n;
        }

        // Broken beams by group, energy by group, part states and how far the cage has moved.
        damageReport() {
            const b = this.body, m = this.meta;
            const groups = {};
            for (let g = 0; g < b.groups.length; g++) groups[b.groups[g]] = { broken: b.gBroken[g], of: b.gCount[g], energy: b.gEnergy[g] };
            const parts = {};
            for (let q = 0; q < m.parts.length; q++) parts[m.parts[q].name] = ['attached', 'open', 'detached'][this.partState[q * PS]];
            const cl = this.cageLocal, cr = this.cageRest;
            let front = 0, cabin = 0, rear = 0, max = 0;
            for (let n = 0; n < m.nCage; n++) {
                const d = Math.hypot(cl[n * 3] - cr[n * 3], cl[n * 3 + 1] - cr[n * 3 + 1], cl[n * 3 + 2] - cr[n * 3 + 2]);
                const k = Math.floor(n / (NX * NY));
                if (k >= m.firstC && k <= m.lastC) cabin = Math.max(cabin, d); else if (k > m.lastC) front = Math.max(front, d); else rear = Math.max(rear, d);
                if (d > max) max = d;
            }
            let burst = 0;
            for (let i = 0; i < this.nw; i++) burst += this.wBurst[i];
            return { damage: this.damage, energy: b.plastic, broken: b.brokenCount, beams: b.nb, groups, parts, deform: { max, front, cabin, rear }, tyresBurst: burst };
        }

        // Energy stored in the squashed tyres and their sideways and lengthways deflection, joules.
        tyreEnergy() {
            let e = 0;
            for (let w = 0; w < this.nw; w++) {
                const kt = this.wBurst[w] ? this.wKt[w] * 2.5 : this.wKt[w];
                e += 0.5 * kt * this.wDefl[w] * this.wDefl[w];
            }
            return e;
        }

        // Burst a tyre (a bullet, a spike strip). i: 0 front left, 1 front right, 2 rear left, 3 rear right.
        burstTyre(i) { if (i >= 0 && i < this.nw) this.wBurst[i] = 1; }

        // Everything that makes this vehicle the damaged thing it is, to keep while it runs on
        // the game's cheap model and give back on promotion.
        saveDamage() {
            const b = this.body, shape = new Float32Array(b.n * 3), tmp = new Float64Array(b.n * 3);
            this.localPositions(tmp);
            shape.set(tmp);
            return {
                shape, restLen: Float32Array.from(b.bL), broken: Uint8Array.from(b.bBroken), burst: Uint8Array.from(this.wBurst),
                plastic: b.plastic, gEnergy: Float64Array.from(b.gEnergy), baseDamage: this.baseDamage, damage: this.damage,
                cage: Float32Array.from(this.cageLocal),
            };
        }

        loadDamage(d) {
            const b = this.body;
            if (!d) return;
            if (d.shape && d.shape.length === b.n * 3) {
                if (!this.shape) this.shape = new Float64Array(b.n * 3);
                this.shape.set(d.shape);
                this.placed = false;            // the next setPose() places this shape
            }
            // (lengths are checked: a state kept in a save may be from a version that built the vehicle otherwise)
            if (d.restLen && d.restLen.length === b.nb) {
                const keep = this.meta.rack.map((q) => q.beam);
                const steer = keep.map((i) => b.bL[i]);
                b.bL.set(d.restLen);
                keep.forEach((i, n) => { b.bL[i] = steer[n]; });
            }
            if (d.broken && d.broken.length === b.nb) {
                b.bBroken.set(d.broken);
                b.gBroken.fill(0);
                let n = 0;
                for (let i = 0; i < b.nb; i++) if (b.bBroken[i]) { b.gBroken[b.bGroup[i]]++; n++; }
                b.brokenCount = n; this._brokenSeen = n;
            }
            if (d.burst && d.burst.length === this.wBurst.length) this.wBurst.set(d.burst);
            if (d.plastic !== undefined) b.plastic = d.plastic;
            if (d.gEnergy && d.gEnergy.length === b.gEnergy.length) b.gEnergy.set(d.gEnergy);
            if (d.baseDamage !== undefined) this.baseDamage = d.baseDamage;
        }

        // The vehicle as a rigid body, for handing back to the game's cheap model:
        // out = { pos[3], quat[4], vel[3], angVel[3], rpm, gear, damage }.
        rigidState(out) {
            out = out || { pos: [0, 0, 0], quat: [0, 0, 0, 1], vel: [0, 0, 0], angVel: [0, 0, 0] };
            for (let i = 0; i < 3; i++) { out.pos[i] = this.framePos[i]; out.vel[i] = this.vel[i]; out.angVel[i] = this.angVel[i]; }
            for (let i = 0; i < 4; i++) out.quat[i] = this.frameQuat[i];
            out.rpm = this.rpm; out.gear = this.gear; out.damage = this.damage;
            return out;
        }

        // Take the vehicle out of the world.
        dispose() { this.world.remove(this.body); this.body.hook = null; }
    }
    return {
        TYPES, KIND_TYPE, NX, NY, FRAC, BUDGET, WS, PS, vehicleParams, paramsFromSpec, buildVehicle, bindPoints, skinPoints, template, templateJob, SoftVehicle,
    };
}

const lib = softbodyVehicleLib(SOFT);
export const SoftVehicle = lib.SoftVehicle;
export const vehicleParams = lib.vehicleParams;
export const paramsFromSpec = lib.paramsFromSpec;
export const buildVehicle = lib.buildVehicle;
export const bindPoints = lib.bindPoints;
export const skinPoints = lib.skinPoints;
export const VEHICLE_TYPES = lib.TYPES;
export const SOFTVEHICLE = lib;
