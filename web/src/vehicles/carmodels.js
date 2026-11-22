// The driving specs of every car, and the way to its body: the catalogue is in
// carprofiles.js, the body generator in carbody.js. The first nine kinds are the game's
// driving classes; every other model drives like its class with its own size, mass,
// power, torque and driven wheels.

import * as THREE from 'three';
import { CAR_MODELS } from '../data/brands.js';
import { buildBody, hasProfile, topProfile, shapeOf } from './carbody.js';
import { applyProfiles, profileNames } from './carprofiles.js';
import { buildWheel, RIM_DESIGNS } from './wheels.js';

// lamp kinds in aMat.w
export const LAMP = { NONE: 0, HEAD: 1, TAIL: 2, SIREN_R: 3, SIREN_B: 4, GLOW: 5, GLASS: 7, INDICATOR: 6 };

// Specs: body (profile t from rear 0 to front 1, heights in metres), wheels, engine.
export const SPECS = {
    saloon: {
        L: 4.85, W: 1.84, H: 1.45, belt: 1.0, bottom: 0.32, wr: 0.33, tw: 0.23, axles: [0.21, 0.79], track: 1.58, roofK: 0.76,
        top: [[0, 0.68], [0.03, 0.9], [0.1, 0.97], [0.22, 1.0], [0.31, 1.37], [0.4, 1.44], [0.57, 1.44], [0.7, 1.03], [0.92, 0.87], [0.985, 0.75], [1, 0.58]],
        mass: 1550, power: 152000, torque: 250, redline: 6600, idle: 800, gears: [3.3, 2.0, 1.42, 1.07, 0.84, 0.68], final: 3.9, drive: 'F', grip: 1.0, cgH: 0.55, brake: 1.0, drag: 0.78,
    },
    hatch: {
        L: 4.26, W: 1.79, H: 1.48, belt: 1.02, bottom: 0.32, wr: 0.33, tw: 0.23, axles: [0.17, 0.795], track: 1.55, roofK: 0.78,
        top: [[0, 0.72], [0.015, 1.05], [0.05, 1.37], [0.11, 1.46], [0.5, 1.47], [0.64, 1.03], [0.9, 0.88], [0.98, 0.75], [1, 0.6]],
        mass: 1400, power: 180000, torque: 370, redline: 6800, idle: 850, gears: [3.4, 2.1, 1.5, 1.15, 0.9, 0.72], final: 3.6, drive: 'F', grip: 1.04, cgH: 0.55, brake: 1.05, drag: 0.55,
    },
    suv: {
        L: 4.9, W: 1.97, H: 1.8, belt: 1.32, bottom: 0.46, wr: 0.39, tw: 0.27, axles: [0.2, 0.79], track: 1.67, roofK: 0.84,
        top: [[0, 0.95], [0.02, 1.28], [0.05, 1.72], [0.1, 1.8], [0.62, 1.8], [0.74, 1.3], [0.93, 1.2], [0.99, 1.02], [1, 0.86]],
        mass: 2100, power: 216000, torque: 353, redline: 6400, idle: 750, gears: [4.7, 3.1, 2.1, 1.67, 1.29, 1.0, 0.84, 0.67], final: 3.45, drive: 'A', grip: 0.95, cgH: 0.72, brake: 0.95, drag: 1.1,
    },
    pickup: {
        L: 5.9, W: 2.03, H: 1.95, belt: 1.4, bottom: 0.5, wr: 0.42, tw: 0.28, axles: [0.18, 0.8], track: 1.72, roofK: 0.84,
        top: [[0, 1.1], [0.012, 1.2], [0.385, 1.2], [0.4, 1.26], [0.425, 1.88], [0.48, 1.95], [0.66, 1.95], [0.73, 1.42], [0.94, 1.33], [0.995, 1.16], [1, 0.96]],
        mass: 2250, power: 298000, torque: 542, redline: 6000, idle: 700, gears: [4.7, 2.99, 2.15, 1.77, 1.52, 1.28, 1.0, 0.85, 0.69, 0.64], final: 3.55, drive: 'R', grip: 0.95, cgH: 0.75, brake: 0.92, drag: 2.2,
    },
    van: {
        L: 5.5, W: 2.05, H: 2.5, belt: 1.28, bottom: 0.46, wr: 0.38, tw: 0.25, axles: [0.2, 0.8], track: 1.74, roofK: 0.93, cabOnly: 0.62,
        top: [[0, 2.32], [0.02, 2.5], [0.74, 2.5], [0.8, 2.3], [0.885, 1.46], [0.97, 1.22], [1, 0.95]],
        mass: 2350, power: 138000, torque: 375, redline: 4800, idle: 750, gears: [4.6, 2.7, 1.7, 1.25, 1.0, 0.78], final: 3.7, drive: 'R', grip: 0.92, cgH: 0.85, brake: 0.9, drag: 1.6,
    },
    muscle: {
        L: 4.78, W: 1.9, H: 1.35, belt: 0.98, bottom: 0.28, wr: 0.35, tw: 0.27, axles: [0.2, 0.79], track: 1.6, roofK: 0.74,
        top: [[0, 0.78], [0.03, 0.96], [0.12, 1.0], [0.19, 1.05], [0.32, 1.3], [0.42, 1.35], [0.55, 1.34], [0.66, 1.0], [0.93, 0.86], [0.99, 0.72], [1, 0.6]],
        mass: 1700, power: 339000, torque: 617, redline: 6500, idle: 750, gears: [2.97, 2.07, 1.43, 1.0, 0.71, 0.57], final: 3.73, drive: 'R', grip: 1.05, cgH: 0.5, brake: 1.08, drag: 0.62, stripes: true, spoiler: 'lip', scoop: true,
    },
    super: {
        L: 4.8, W: 2.03, H: 1.14, belt: 0.86, bottom: 0.2, wr: 0.36, tw: 0.32, axles: [0.18, 0.775], track: 1.72, roofK: 0.7,
        top: [[0, 0.8], [0.04, 0.92], [0.15, 0.95], [0.3, 1.04], [0.4, 1.12], [0.52, 1.13], [0.62, 0.98], [0.78, 0.78], [0.95, 0.66], [1, 0.48]],
        mass: 1575, power: 566000, torque: 690, redline: 8500, idle: 1000, gears: [3.9, 2.4, 1.7, 1.3, 1.05, 0.87, 0.75], final: 3.0, drive: 'A', grip: 1.25, cgH: 0.42, brake: 1.25, drag: 0.6, spoiler: 'wing', intakes: true, downforce: 0.6,
    },
};
SPECS.police = { ...SPECS.saloon, mass: 1950, power: 300000, torque: 515, gears: [4.7, 2.99, 2.15, 1.77, 1.52, 1.28, 1.0, 0.85, 0.69, 0.64], final: 3.15, drive: 'A', grip: 1.08, brake: 1.1, police: true, redline: 6500, drag: 1.0 };
SPECS.taxi = { ...SPECS.saloon, taxi: true };
// the bodies' real sizes, and the models added with the body generator (carprofiles.js)
applyProfiles(SPECS);
// each model's own roof line and roof width, in the form the first specs had them (the soft-body solver reads these)
for (const id of Object.keys(SPECS)) if (hasProfile(id)) Object.assign(SPECS[id], topProfile(id));
const MORE_NAMES = profileNames();

// The bonnet camera: just ahead of the windscreen and high enough above the bonnet that
// only its front edge shows at the bottom of the picture. Origin as the body geometry
// (ground, midway between the axles).
export function bonnetCamera(kind) { const S = shapeOf(kind); return { x: 0, y: S.top(S.cowlX + 0.1) + 0.4, z: S.xMid - (S.cowlX + 0.12) }; }

export function modelName(kind) {
    const m = MORE_NAMES[kind] || CAR_MODELS[kind];
    return m ? `${m.make} ${m.model}` : kind;
}

// Returns { geometry, spec, wheels: [{x,y,z,r,w,front,left}], lights, parts ... } with
// origin on the ground midway between the axles, front towards +z.
export function buildCarGeometry(kind, lod = 0) {
    const m = buildBody(kind, lod);
    m.spec = SPECS[kind];
    return m;
}

// ------------------------------------------------------------------ wheels
export const RIMS = RIM_DESIGNS;
export function buildWheelGeometry(r, w, rim = 'five', rimColor = 0xc8ccd0) { return buildWheel(r, w, rim === 'lod' ? 'five' : rim, rimColor, rim === 'lod' ? 2 : 0); }
void THREE;
