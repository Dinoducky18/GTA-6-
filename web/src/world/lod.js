// The level-of-detail policy (round 9): one place that says how far each level of a thing is kept, by the size it has
// on the screen rather than by raw distance.
//
// Every LOD table in the game (the building kit's radii, the cars' near/mid/far distances, the people's) was set for a
// 4.6 m car, a 1.8 m person and a storey-sized kit piece seen with the normal camera (62 degrees) on a 1080-line picture;
// those tables stay as they are and are the reference. What this file adds:
//   - size: a thing twice the reference size keeps each level twice as far (a bus, a lorry, a tall tower's pieces), one
//     half the size drops it at half the distance (a small hatchback, a child): the switch happens at the same number of
//     pixels on the screen;
//   - the camera: zooming in (the phone's camera, a scope) narrows the view, everything is bigger on the screen, so
//     detail is kept further (and dropped sooner with a wider view);
//   - the bias of the quality preset (LOD_BIAS): Ultra keeps detail a quarter further than High, Low drops it a quarter
//     sooner; the tables already differ by quality, so the bias multiplies only the things whose table does not
//     (the far facade hand-over, the kit's cross-fade band);
//   - the frame floor (core/floor.js): its 'draw' step (shorter draw distance and far detail, 0.7, then 0.45) scales every
//     level's distance down with it, and its 'veg' step the kit's, so a slow machine sheds detail before it sheds pixels.
//
//   setLodQuality(q, floorKnobs)    when the settings or the floor change (game.js applySettings)
//   lodCamera(camera)               every frame, cheap (the traffic's draw calls it with the game's camera)
//   lodK()                          the factor for a thing of the reference size
//   lodScale(size, ref)             the factor for a thing `size` big against a reference `ref`
//   lodBias()                       the quality's bias times the floor's
//
// Plain numbers in, plain numbers out: node can run it.

export const LOD_BIAS = { verylow: 0.6, low: 0.75, medium: 0.9, high: 1, ultra: 1.25 };
const REF_FOV = 62;             // degrees: the game camera's (main.js)
const REF_TAN = Math.tan(REF_FOV * Math.PI / 360);

export const LOD = { bias: 1, floor: 1, veg: 1, cam: 1, k: 1, name: 'high' };

export function setLodQuality(q, knobs) {
    LOD.name = (q && q.name) || 'high';
    LOD.bias = LOD_BIAS[q && q.level === 'verylow' ? 'verylow' : LOD.name] ?? 1;
    LOD.floor = knobs && knobs.draw < 1 ? knobs.draw : 1;
    LOD.veg = knobs && knobs.veg < 1 ? knobs.veg : 1;
    LOD.k = LOD.cam * LOD.floor;
}

// (a narrower view than the reference: things are bigger on the screen; capped so a scope does not build every car in full)
export function lodCamera(camera) {
    if (!camera || !camera.fov) return;
    const t = Math.tan(camera.fov * Math.PI / 360) / Math.max(1e-3, camera.zoom || 1);
    LOD.cam = Math.min(2.5, Math.max(0.6, REF_TAN / t));
    LOD.k = LOD.cam * LOD.floor;
}

export const lodK = () => LOD.k;
export const lodScale = (size, ref) => LOD.k * Math.min(3, Math.max(0.4, size / ref));
export const lodBias = () => LOD.bias * LOD.floor;
