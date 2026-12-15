// Houston's things to find and see for the Content pack (round 31): the source of activities/houston.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of the city by id; a set of
// collectables is spread over the map by the game's own rule (game/content/activities.js spreadOut).
export default {
    format: 1,
    city: 'houston',
    activities: [
        { id: 'cp_hou_artcars', kind: 'collect', name: 'Lost Art Car Hubcaps', reward: { tier: 'medium' }, blurb: 'The art car parade came through with bottle caps, mirrors and plastic flowers glued to every panel, and shed its painted hubcaps all over town.', spread: { count: 18, gap: 260 } },
        {
            id: 'cp_hou_sights', kind: 'sight', name: 'Bayou City Sights', reward: { tier: 'small' },
            blurb: 'The places every visitor to Houston should see, heat or no heat.',
            points: [{ landmark: 'city_hou_waterwall' }, { landmark: 'city_hou_olddome' }, { landmark: 'city_hou_cistern' }, { landmark: 'city_hou_pool' }, { landmark: 'city_hou_fountain' }, { landmark: 'city_hou_greenlawn' }, { landmark: 'city_hou_cranes' }, { landmark: 'city_hou_cityhall' }],
            pointNames: ['The Waterwall', 'The Old Dome', 'The Old Cistern', 'Hermann Park Reflecting Pool', 'Museum Circle Fountain', 'Discovery Green', 'Turning Basin Wharves', 'City Hall and the Reflecting Lawn'],
        },
    ],
};
