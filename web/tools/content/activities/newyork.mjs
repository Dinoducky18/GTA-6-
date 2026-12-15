// New York's things to find and see for the Content pack (round 31): the source of activities/newyork.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of data/cities/newyork.js by id;
// a set of collectables is spread over the map by the game's own rule.
export default {
    format: 1,
    city: 'newyork',
    activities: [
        { id: 'cp_ny_tokens', kind: 'collect', name: 'Old Subway Tokens', reward: { tier: 'medium' }, blurb: 'Brass tokens from before the cards, hidden on stoops, ledges and fire escapes by a retired token clerk who misses them.', spread: { count: 20, gap: 220 } },
        { id: 'cp_ny_gargoyles', kind: 'collect', name: 'Pigeon Gargoyles', reward: { tier: 'small' }, blurb: 'Little stone pigeons a sculptor has been leaving on the city\'s cornices for thirty years. Nobody has found them all.', spread: { count: 14, gap: 260 } },
        {
            id: 'cp_ny_sights', kind: 'sight', name: 'The Postcard Run', reward: { tier: 'small' },
            blurb: 'Every postcard on every rack in Midtown, seen for real.',
            points: [{ landmark: 'city_empire' }, { landmark: 'city_chrysler' }, { landmark: 'city_flatiron' }, { landmark: 'city_timessquare' }, { landmark: 'city_grandcentral' }, { landmark: 'city_oneworld' }, { landmark: 'city_brooklynbridge' }, { landmark: 'city_batteryferry' }, { landmark: 'city_pond' }],
            pointNames: ['Empire State Building', 'Chrysler Building', 'Flatiron Building', 'Times Square', 'Grand Central Terminal', 'One World Trade Center', 'Brooklyn Bridge', 'The Battery Ferry', 'The Pond in Central Park'],
        },
    ],
};
