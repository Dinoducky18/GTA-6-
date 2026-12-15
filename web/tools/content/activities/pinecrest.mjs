// Pine Crest's things to find and see for the Content pack (round 31): the source of activities/pinecrest.json.
// Plain data (web/src/game/content/validate.js checkActivities). A sight is a landmark of the region by id; a set of
// collectables is spread over the map by the game's own rule (game/content/activities.js spreadOut).
export default {
    format: 1,
    city: 'pinecrest',
    activities: [
        { id: 'cp_pc_nuggets', kind: 'collect', name: 'Lost Silver Nuggets', reward: { tier: 'medium' }, blurb: 'The old miners hid their finds all over the valley, and some are still out there.', spread: { count: 18, gap: 240 } },
        {
            id: 'cp_pc_sights', kind: 'sight', name: 'Pine Crest Sights', reward: { tier: 'small' },
            blurb: 'The places every visitor should see.',
            points: [{ landmark: 'city_pc_lookout' }, { landmark: 'city_pc_dam' }, { landmark: 'city_pc_lift' }, { landmark: 'city_pc_mine' }, { landmark: 'city_pc_springs' }, { landmark: 'city_pc_watertower' }, { landmark: 'city_pc_depot' }, { landmark: 'city_pc_arch' }],
            pointNames: ['Eagle Point Lookout', 'Silver Lake Dam', 'Crest Peak Chairlift', 'Old Glory Mine', 'Clearwater Hot Springs', 'The Town Water Tower', 'Pine Crest Depot', 'The Welcome Arch'],
        },
    ],
};
