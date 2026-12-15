// Cape Harbor's things to find and see for the Content pack (round 31): the source of activities/capeharbor.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of the region by id; a set of
// collectables is spread over the map by the game's own rule (game/content/activities.js spreadOut).
export default {
    format: 1,
    city: 'capeharbor',
    activities: [
        { id: 'cp_ch_agates', kind: 'collect', name: 'Cape Agates', reward: { tier: 'medium' }, blurb: 'Polished agates turn up all over the cape after a winter storm, if you know where to look.', spread: { count: 18, gap: 260 } },
        {
            id: 'cp_ch_sights', kind: 'sight', name: 'Cape Harbor Sights', reward: { tier: 'small' },
            blurb: 'The places every visitor to the coast should see.',
            points: [{ landmark: 'city_ch_light' }, { landmark: 'city_ch_lookout' }, { landmark: 'city_ch_pier' }, { landmark: 'city_ch_cannery' }, { landmark: 'city_ch_coastguard' }, { landmark: 'city_ch_surf' }, { landmark: 'city_ch_church' }, { landmark: 'city_ch_watertower' }],
            pointNames: ['Cape Harbor Light', 'Haystack Bluff Lookout', 'Seafoam Pier', 'Gray Gull Cannery', 'The Coast Guard Station', 'Seafoam Surf Shacks', 'Mariners\' Chapel', 'The Harbor Water Tower'],
        },
    ],
};
