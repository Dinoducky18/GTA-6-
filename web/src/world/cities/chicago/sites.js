// What Chicago's builders leave for the city's running part (runtime.js, browser only) and for its activities: plain
// data, filled in while the world's static content is made (elevated.js), read once the game stands.
//   LOOP      the elevated loop's track: { pts: [{ x, y, z }] round the rectangle (the rails' top on the outer track,
//             clockwise seen from above), stops: [distance along the loop's middle of each station], len (of the
//             outer track), walk: [{ x, z, d }] the pavement inside the loop under it (d along the middle), mid (the
//             length of the loop's middle) }
//   STATIONS  every station of the elevated: [{ x, z, y, name, yaw }] (y: the platform's top)
export const CHI_SITES = { LOOP: null, STATIONS: [] };
