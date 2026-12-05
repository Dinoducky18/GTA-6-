// Los Angeles (round 23): what the static pass (landmarks.js, beach.js: node.js and the browser) leaves for the
// running pieces (runtime.js: browser only). Plain data, no imports.
//   SIGN   the Hollywood Sign's letter strokes, each { x, y, z, w, h, yaw }: the centre of its front face, its size
//          and its turn; runtime.js lays a lit face on each at night
//   BEACH  the beach's layout once it is built (beach.js), for the runtime and the activity: null until then
export const LA_SITES = { SIGN: [], BEACH: null };
