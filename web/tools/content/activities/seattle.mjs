// Seattle's things to find and see for the Content pack (round 31): the source of activities/seattle.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of the city by id; a set of
// collectables is spread over the map by the game's own rule (game/content/activities.js spreadOut).
export default {
    format: 1,
    city: 'seattle',
    activities: [
        { id: 'cp_sea_floats', kind: 'collect', name: 'Glass Fishing Floats', reward: { tier: 'medium' }, blurb: 'Old green and blue glass floats from the fishing nets, hidden around the city by a glassblower who wanted people to look down for once instead of up at the rain.', spread: { count: 18, gap: 240 } },
        {
            id: 'cp_sea_sights', kind: 'sight', name: 'Emerald City Sights', reward: { tier: 'small' },
            blurb: 'The places every visitor to Seattle should see, umbrella optional.',
            points: [{ landmark: 'city_sea_needle' }, { landmark: 'city_sea_market' }, { landmark: 'city_sea_wheel' }, { landmark: 'city_sea_locks' }, { landmark: 'city_sea_troll' }, { landmark: 'city_sea_gasworks' }, { landmark: 'city_sea_houseboats' }, { landmark: 'city_sea_lookout' }, { landmark: 'city_sea_watertower' }],
            pointNames: ['The Needle Tower', 'Bluff Market', 'The Pier Wheel', 'Ballard Locks', 'The Bridge Troll', 'Gas Works Park', 'Eastlake Houseboats', 'Queen Anne Lookout', 'Volunteer Park Water Tower'],
        },
    ],
};
