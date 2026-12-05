// Round 22 (graphics): the season of the city being played.
//
// A city has a season from the calendar (the day of the year the weather keeps: world/weather/sim.js) or from
// the Season setting. What a season does depends on the city's climate (data/cities/<id>.js `weather.climate`, or
// its own `weather.seasons` table):
//   temperate (New York)   autumn colour, bare trees, snow lying on the ground and the roofs in winter, blossom in spring
//   humid     (Atlanta)    the same, with only a thin, patchy snow cover in the depth of winter
//   dry, desert (Los Angeles, Las Vegas)   the light and the temperature shift, nothing else
//   tropical  (Miami)      nothing: Miami stays exactly as it was (its dry and wet season tint of round 19)
// Everything a season changes is a number in a uniform or in the weather's ground grid: no shader is compiled and
// nothing is built when the season changes.
//
// The state object is the game's `game.season` (game/weather/wxgame.js puts it there), kept up to date in place:
//   name      'spring' | 'summer' | 'autumn' | 'winter'
//   doy       day of the year, 0..365
//   autumn    0..1 how far the leaves have turned
//   bare      0..1 how many leaves are down
//   blossom   0..1
//   winter    0..1 the depth of winter
//   snowCover centimetres of snow that lie by the season alone (0 where the city has none)
//   leaves    false where the city's trees do not follow the season
//   clothes   'summer' | 'mild' | 'cold' | 'winter': what people would wear (a field for the people's code to read)
// Plain data and arithmetic: node.js reads this file too (the tests).

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// what each climate's seasons do: leaf (0..1 how much the trees follow), snow (cm lying in deep winter), light
// (the sun's path follows the calendar)
export const CLIMATE_SEASONS = {
    temperate: { leaf: 1, snow: 9, light: true },
    humid: { leaf: 1, snow: 4.5, light: true },
    dry: { leaf: 0, snow: 0, light: true },
    desert: { leaf: 0, snow: 0, light: true },
    tropical: { leaf: 0, snow: 0, light: false },
};
// the day each named season of the Season setting stands for (the same days as world/weather/sim.js SEASON_DAY)
export const SEASON_DAY = { spring: 105, summer: 200, autumn: 290, winter: 20 };
export const SEASON_NAMES = ['spring', 'summer', 'autumn', 'winter'];

// the name of the season on a day of the year (northern hemisphere, by the months: March to May is spring)
export function seasonName(doy) {
    const d = ((doy % 365) + 365) % 365;
    return d < 59 ? 'winter' : d < 151 ? 'spring' : d < 243 ? 'summer' : d < 334 ? 'autumn' : 'winter';
}
// today's day of the year on the player's own calendar
export function realDayOfYear(date = new Date()) {
    const start = Date.UTC(date.getFullYear(), 0, 1), now = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.round((now - start) / 864e5);
}
// the sun's declination in radians on a day of the year
export function declination(doy) { return 23.44 * Math.PI / 180 * Math.sin(TAU * (doy - 81) / 365); }

export function makeSeason() {
    return { name: 'summer', doy: 200, autumn: 0, bare: 0, blossom: 0, winter: 0, snowCover: 0, leaves: false, light: false, dec: 12 * Math.PI / 180, clothes: 'summer', city: false };
}

// Fill `out` for a day of the year. cw: the city's weather table (null in Miami: nothing follows the season).
export function seasonAt(doy, cw, out = makeSeason()) {
    const d = ((doy % 365) + 365) % 365;
    out.doy = d; out.name = seasonName(d); out.city = !!cw;
    const table = cw ? { ...(CLIMATE_SEASONS[cw.climate] || CLIMATE_SEASONS.temperate), ...(cw.seasons || {}) } : CLIMATE_SEASONS.tropical;
    // the year as a circle, so that winter runs across the new year without a seam
    const win = clamp(Math.cos(TAU * (d - 20) / 365) * 1.7 - 0.45, 0, 1);            // 1 from about mid December to the end of January
    const turn = sstep(262, 292, d) * (1 - sstep(318, 345, d));                     // the leaves' colour: October, into November
    const down = d > 200 ? sstep(300, 342, d) : 1 - sstep(84, 112, d);              // the leaves down: late November to the start of April
    const bloom = sstep(84, 100, d) * (1 - sstep(124, 142, d));                     // blossom: April
    out.winter = win;
    out.leaves = table.leaf > 0;
    out.autumn = turn * table.leaf; out.bare = down * table.leaf; out.blossom = bloom * table.leaf;
    out.snowCover = (table.snow || 0) * sstep(0.45, 0.9, win);
    out.light = !!table.light;
    out.dec = table.light ? declination(d) : 12 * Math.PI / 180;
    // what people would wear, by the year's own temperature on that day (the weather may still say otherwise)
    const tmean = cw ? (cw.tmeanYear ?? 15) + (cw.tswing ?? 10) * Math.cos(TAU * (d - 200) / 365) : 25;
    out.tmean = tmean;
    out.clothes = tmean < 4 ? 'winter' : tmean < 11 ? 'cold' : tmean < 19 ? 'mild' : 'summer';
    return out;
}
