// What Seattle's builders leave for the city's running part (runtime.js, browser only) and for its activities: plain
// data, filled in while the world's static content is made (landmarks.js), read once the game stands.
//   FERRY   the ferry slip by the terminal: { x, z } the middle of a ferry lying in the slip (its bow at the shore),
//           shore: the x of the bulkhead it noses up to, half: half the gap of water between the two piers
//   NEEDLE  the needle tower's foot: { x, z, y, yaw } (its legs are drawn by runtime.js as sloped pieces)
export const SEA_SITES = { FERRY: null, NEEDLE: null };
