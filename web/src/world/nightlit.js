// Round 22 (graphics): how the share of lit windows depends on the height of the building, as three numbers the
// facade shaders read (world/buildings.js, world/facadeplain.js, world/pbr/facade.js): x for a low building (5 m), y
// for a tall one (30 m and more), z the share a nightlife building keeps lit whatever the hour (0: no such rule). The old rule was mix(0.55, 1.25, ...): those are the values here until a city's night sets its own
// (render/citynight.js). A uniform: nothing is compiled when it changes. Plain data beside three.js's vector.
import * as THREE from 'three';

export const LIT_K = { value: new THREE.Vector3(0.55, 1.25, 0) };
