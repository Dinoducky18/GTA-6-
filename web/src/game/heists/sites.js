// Where the crew heists happen: ONE table, so that a later map (a real-layout coast that
// replaces the coastal districts) can move every heist by editing this file or by
// setting game.heistSites before the missions start.
//
// Each entry gives rules of missions/where.js (a district by its kind, a zone, a pick
// among the lots found) or plain coordinates ({ x, z }), for:
//   at      the planning board's marker (the safehouse where the board hangs)
//   target  the place itself (the door of the bank, the jewellers, the ambush point ...)
//   plant   where the switch car is left before the job
//   drop    where the take is brought at the end
//   gear    where the gear is bought (a crime place: 'hardware' or a spot 'gunshops')
//
// The kinds used here exist on the map of main: 'downtown' (Downtown Core), 'deco' (Coral
// Beach, with its strip of clubs behind the hotels), 'marina' (Palm Isles), 'port'
// (Seaport), 'towers' (Bayfront), 'airport' (Meridian International, for the highway
// stretch past it), 'old' (Old Quarter) and 'industry' (Rustbelt). If a kind is not on the
// map (another layout), the rule's `or` is used, and failing that the district rule of
// `fallback` below.
//
//   game.heistSites = { cr_halcyon: { target: { x: 120, z: 640 } } }   // moves one target

export const HEIST_SITES = {
    cr_halcyon: {
        at: { district: 'old', zone: 'old town', pick: 14 },
        // a bank of the crime system (a building with a strongroom and its vault door), the one nearest the middle of Downtown Core
        target: { crime: 'bank', district: 'downtown', reach: 900, or: { district: 'downtown', zone: 'centre', pick: 5 } },
        plant: { district: 'old', zone: 'old town', pick: 20 },
        drop: { district: 'industry', zone: 'industrial', pick: 9 },
        gear: { crime: 'hardware', or: { district: 'old', pick: 3 } },
    },
    cr_seaglass: {
        at: { district: 'marina', pick: 3, or: { district: 'beach', pick: 1 } },
        target: { district: 'deco', pick: 4, or: { district: 'beach', zone: 'centre', pick: 7 } },
        plant: { district: 'deco', pick: 18, or: { district: 'beach', pick: 12 } },
        drop: { district: 'marina', pick: 10, or: { district: 'villas', pick: 4 } },
        gear: { crime: 'hardware', or: { district: 'deco', pick: 9 } },
    },
    cr_sirocco: {
        at: { district: 'marina', pick: 3, or: { district: 'beach', pick: 1 } },
        // the club strip behind the Art Deco hotels (lots tagged as nightlife sit inland of the beach)
        target: { district: 'deco', pick: 11, or: { district: 'beach', zone: 'centre', pick: 3 } },
        plant: { district: 'towers', pick: 6, or: { district: 'downtown', pick: 7 } },
        drop: { district: 'industry', zone: 'industrial', pick: 3 },
        gear: { spot: 'gunshops' },
    },
    cr_ironside: {
        at: { district: 'industry', zone: 'industrial', pick: 12 },
        target: { district: 'airport', road: 'lane', pick: 2, or: { district: 'docks', road: 'lane', pick: 4 } },
        plant: { district: 'civic', pick: 5, or: { district: 'ridge', pick: 2 } },
        drop: { district: 'foundry', pick: 4, or: { district: 'industry', pick: 6 } },
        gear: { spot: 'gunshops' },
    },
    cr_brisa: {
        at: { district: 'marina', pick: 3, or: { district: 'beach', pick: 1 } },
        target: { district: 'marina', pick: 16, or: { district: 'villas', zone: 'residential', pick: 6 } },
        plant: { district: 'deco', pick: 22, or: { district: 'beach', pick: 5 } },
        drop: { district: 'towers', pick: 12, or: { district: 'downtown', pick: 9 } },
        gear: { crime: 'clothes', or: { district: 'deco', pick: 2 } },
    },
    cr_kestrel: {
        at: { district: 'industry', zone: 'industrial', pick: 12 },
        target: { district: 'port', pick: 8, or: { district: 'docks', zone: 'industrial', pick: 11 } },
        plant: { district: 'airport', pick: 6, or: { district: 'industry', pick: 14 } },
        drop: { district: 'foundry', pick: 9, or: { district: 'industry', pick: 2 } },
        gear: { spot: 'gunshops' },
    },
    cr_reserve: {
        at: { district: 'marina', pick: 3, or: { district: 'beach', pick: 1 } },
        // the bank building nearest the middle of Bayfront (its strongroom is the reserve's vault)
        target: { crime: 'bank', district: 'towers', reach: 900, or: { district: 'towers', pick: 2 } },
        plant: { district: 'civic', pick: 9, or: { district: 'midtown', pick: 4 } },
        drop: { district: 'ridge', pick: 3, or: { district: 'industry', pick: 11 } },
        gear: { spot: 'gunshops' },
    },
};

// The last resort when neither the rule nor its `or` finds a place on the map in use.
const FALLBACK = { district: 'downtown', pick: 1 };

// The rule for one part of one heist (game.heistSites first, then the table), with the
// fallback chained on as `or` so that where.js always has something to find. (A crime
// place, such as a bank, is only known once its building has streamed in: until then the
// job uses the `or` and moves to the bank when it is found, as the missions' own heists do.)
export function siteRule(game, id, part) {
    const over = game && game.heistSites && game.heistSites[id] && game.heistSites[id][part];
    const base = HEIST_SITES[id] && HEIST_SITES[id][part];
    const r = over || base || FALLBACK;
    if (r.x !== undefined) return r;
    if (!r.or) return { ...r, or: FALLBACK };
    return r.or.or ? r : { ...r, or: { ...r.or, or: FALLBACK } };
}
