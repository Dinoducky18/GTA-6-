// Millbrook's things to find and see for the Content pack (round 31): the source of activities/millbrook.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of the region by id; a set of
// collectables is spread over the map by the game's own rule (game/content/activities.js spreadOut).
export default {
    format: 1,
    city: 'millbrook',
    activities: [
        { id: 'cp_mb_ribbons', kind: 'collect', name: 'Lost Fair Ribbons', reward: { tier: 'medium' }, blurb: 'A hundred years of county fair ribbons blew out of the show barn in the big wind of last June. Some are still out in the fields.', spread: { count: 16, gap: 280 } },
        {
            id: 'cp_mb_sights', kind: 'sight', name: 'Millbrook County Sights', reward: { tier: 'small' },
            blurb: 'The places on every postcard of the county.',
            points: [{ landmark: 'city_mb_courthouse' }, { landmark: 'city_mb_bridge' }, { landmark: 'city_mb_elevator' }, { landmark: 'city_mb_dam' }, { landmark: 'city_mb_fair' }, { landmark: 'city_mb_church' }, { landmark: 'city_mb_watertower' }, { landmark: 'city_mb_pier' }, { landmark: 'city_mb_arch' }],
            pointNames: ['Millbrook County Courthouse', 'Sugarloaf Covered Bridge', 'Farmers Co-op Grain Elevator', 'Old Mill Dam', 'Millbrook County Fairgrounds', 'Cedar Corners Church', 'The Millbrook Water Tower', 'Heron Lake Pier', 'The Welcome Arch'],
        },
    ],
};
