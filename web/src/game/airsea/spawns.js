// Where the helicopters, planes and boats of sbs-hd-vehicles wait (a data table). Each row:
//
//   id      a name of its own (a row added twice with the same id is kept once)
//   kind    'heli' | 'plane' | 'boat'
//   type    the index in HELI_TYPES (vehicles/heli.js), PLANE_TYPES (plane.js) or BOAT_TYPES (boat.js)
//   x, z    where (metres, game coordinates), and yaw (radians, 0 faces +z)
//   find    how the exact place is looked for round (x, z) when the game starts or the player comes near:
//             'open'   open, level, dry ground within r m (an apron, a heliport, a field)
//             'roof'   the flat top of a building within r m, between minH and maxH metres above the street,
//                      at least minSize m across (the helicopter waits on the roof; the roof becomes walkable)
//             'water'  water deep enough within r m (a marina, a pier, a quay)
//             (none)   exactly at (x, z)
//   label   what the map calls it (optional)
//
// Other pieces (the bigger map's airport and marina, sbs-hd-map) add theirs with addVehicleSpawns([...]) before
// or after the game starts; game/airsea/index.js picks new rows up within two seconds. Nothing here is made until
// the player comes within the fleet's distance (Fleet.NEAR, 1.5 km), and nothing at all in the Mini edition.

import { RUNWAY, AIRPORT, DISTRICTS } from '../../world/plan.js';

const zA = RUNWAY.z - 72;      // the Airfield's apron row (the planes stand on it too, further west)
export const VEHICLE_SPAWNS = [
    // ---- the Airfield: two helicopters on the apron east of the planes
    { id: 'airfield-heli-1', kind: 'heli', type: 0, x: RUNWAY.x0 + 500, z: zA, yaw: Math.PI / 2, find: 'open', r: 40, label: 'Helicopter (Airfield)' },
    { id: 'airfield-heli-2', kind: 'heli', type: 1, x: RUNWAY.x0 + 560, z: zA, yaw: Math.PI / 2, find: 'open', r: 40, label: 'Helicopter (Airfield)' },
    // ---- Meridian International: one on the field's edge
    { id: 'airport-heli', kind: 'heli', type: 0, x: AIRPORT.x + 380, z: AIRPORT.z - 140, yaw: 0, find: 'open', r: 120, label: 'Helicopter (Meridian International)' },
    // ---- roofs: a news helicopter on a Downtown tower, one on the Harborside offices
    { id: 'downtown-roof', kind: 'heli', type: 2, x: DISTRICTS[0].seed[0] + 40, z: DISTRICTS[0].seed[1] - 60, yaw: 0, find: 'roof', r: 260, minH: 14, maxH: 140, minSize: 9, label: 'News helicopter (roof)' },
    { id: 'harbor-heliport', kind: 'heli', type: 1, x: DISTRICTS[1].seed[0] - 120, z: DISTRICTS[1].seed[1] - 80, yaw: Math.PI, find: 'open', r: 160, label: 'Heliport (Harborside)' },
    // ---- boats: a speedboat and a jet ski more at the Boardwalk pier and the Harborside quay
    { id: 'pier-speedboat', kind: 'boat', type: 1, x: DISTRICTS[2].seed[0] + 25, z: DISTRICTS[2].seed[1] + 260, yaw: Math.PI, find: 'water', r: 120, label: 'Speedboat (pier)' },
    { id: 'pier-jetski', kind: 'boat', type: 0, x: DISTRICTS[2].seed[0] + 5, z: DISTRICTS[2].seed[1] + 240, yaw: Math.PI, find: 'water', r: 120, label: 'Jet ski (pier)' },
    { id: 'quay-speedboat', kind: 'boat', type: 1, x: DISTRICTS[1].seed[0] + 60, z: DISTRICTS[1].seed[1] + 120, yaw: Math.PI, find: 'water', r: 160, label: 'Speedboat (quay)' },
];

let version = 0;
// Add rows (for other pieces of the game); returns how many were new.
export function addVehicleSpawns(rows) {
    let n = 0;
    for (const r of rows || []) {
        if (!r || !r.kind || !Number.isFinite(r.x) || !Number.isFinite(r.z)) continue;
        if (r.id && VEHICLE_SPAWNS.some((s) => s.id === r.id)) continue;
        VEHICLE_SPAWNS.push(r); n++;
    }
    if (n) version++;
    return n;
}
export function spawnsVersion() { return version; }
